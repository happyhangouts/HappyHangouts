import React from "react";
import { X, MessageCircle, Sparkles, Loader2 } from "lucide-react";
import { motion } from "motion/react";
import { audio } from "../utils/audio";
import { CompanionProfile } from "../App";

export type DispatchStatus = "waiting" | "confirmed" | "declined" | "expired";

interface HangoutRequestDispatcherProps {
  companion: CompanionProfile;
  meetingLocation: string;
  meetingDate: string;
  meetingTime: string;
  durationPrice?: number;
  durationLabel?: string;
  bookingId?: string | null;
  happyKeyPin?: string | null;
  isFirstFree?: boolean;
  womenOnly?: boolean;
  isAlreadyUnlocked?: boolean;
  seekerName?: string;
  seekerPhone?: string;
  onPartnerAccepted?: (companionId: string) => void;
  onClose: () => void;
  onMatchAnother?: () => void;
  canAutoAccept?: boolean;
  autoAcceptBusy?: boolean;
  onAutoAcceptNow?: () => void;
  triggerBoom?: (msg?: string) => void;
}

export default function HangoutRequestDispatcher({
  companion,
  meetingLocation,
  meetingDate,
  meetingTime,
  durationPrice = 199,
  durationLabel = "1 hr",
  bookingId = null,
  happyKeyPin = null,
  womenOnly = false,
  seekerName = "Member",
  seekerPhone = "",
  onClose,
  onMatchAnother,
  canAutoAccept = false,
  autoAcceptBusy = false,
  onAutoAcceptNow,
}: HangoutRequestDispatcherProps) {
  const activePartnerName = womenOnly ? companion.womenCaptainName : companion.name;
  const bookingModeTag = womenOnly ? " (Women-Only)" : "";

  const waMessage =
    `Hi Happy Hangouts! Booking Request (${bookingId || "New"}):\n` +
    `• Member: ${seekerName}${seekerPhone ? ` (+91 ${seekerPhone})` : ""}\n` +
    `• Hangout Partner: ${activePartnerName}${bookingModeTag}\n` +
    `• Activity: ${companion.experienceTitle} (${companion.categoryLabel})\n` +
    `• Time Period: ${meetingDate} (${meetingTime}) · ${durationLabel}\n` +
    `• Location: ${meetingLocation}\n` +
    `• Price: ₹${durationPrice}\n` +
    `Tracked automatically in the app.`;

  const waUrl = `https://wa.me/917217813236?text=${encodeURIComponent(waMessage)}`;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      className="fixed inset-0 z-50 bg-[#0B1230]/65 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 16, filter: "blur(6px)" }}
        animate={{ opacity: 1, scale: 1, y: 0, filter: "blur(0px)" }}
        exit={{ opacity: 0, scale: 0.95, y: 12 }}
        transition={{ type: "spring", stiffness: 360, damping: 28 }}
        className="hh-holo-beam bg-white rounded-3xl max-w-md w-full shadow-[0_32px_90px_-20px_rgba(1,28,146,0.52)] p-7 sm:p-9 relative my-auto text-[#0B1230] space-y-7"
      >
        {/* Minimal Header */}
        <motion.button
          type="button"
          whileHover={{ scale: 1.06 }}
          whileTap={{ scale: 0.92 }}
          onClick={() => {
            audio.playClick();
            onClose();
          }}
          className="absolute top-5 right-5 w-11 h-11 rounded-full hover:bg-[#F3F7FF] text-[#475569] hover:text-[#0B1230] flex items-center justify-center transition-colors cursor-pointer"
          aria-label="Close"
        >
          <X className="w-4 h-4" />
        </motion.button>

        <div className="space-y-3 pr-8">
          <div className="relative w-12 h-12 rounded-full bg-[#19C37D]/15 text-[#108A54] flex items-center justify-center">
            <motion.span
              initial={{ scale: 0.8, opacity: 0.75 }}
              animate={{ scale: 1.75, opacity: 0 }}
              transition={{ duration: 1.5, repeat: Infinity, ease: "easeOut" }}
              className="absolute inset-0 rounded-full border-2 border-[#19C37D]/55 pointer-events-none"
            />
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="w-5 h-5"
              aria-hidden="true"
            >
              <motion.path
                d="M5 13l4 4L19 7"
                initial={{ pathLength: 0, opacity: 0 }}
                animate={{ pathLength: 1, opacity: 1 }}
                transition={{ duration: 0.45, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
              />
            </svg>
          </div>
          <div className="space-y-1">
            <h3 className="font-display text-2xl font-extrabold text-[#0B1230] tracking-tight">
              Request Sent
            </h3>
            <p className="text-sm text-[#475569] leading-relaxed">
              Sent to <strong className="text-[#0B1230]">{activePartnerName}</strong>. Photo, full profile &amp; live chat unlock once they accept.
            </p>
          </div>
        </div>

        {/* Clean Hairline Summary (Staggered Spatial Reveal) */}
        <dl className="border-y border-[#0B1230]/10 divide-y divide-[#0B1230]/8 text-sm">
          <motion.div
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.25, delay: 0.08 }}
            className="py-3.5 flex items-baseline justify-between gap-4"
          >
            <dt className="text-xs font-medium text-[#64748B] shrink-0">Experience</dt>
            <dd className="font-semibold text-[#0B1230] text-right truncate">
              {companion.experienceTitle}
            </dd>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.25, delay: 0.13 }}
            className="py-3.5 flex items-baseline justify-between gap-4"
          >
            <dt className="text-xs font-medium text-[#64748B] shrink-0">When</dt>
            <dd className="font-semibold text-[#0B1230] text-right">
              {meetingDate} · {meetingTime}
            </dd>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.25, delay: 0.18 }}
            className="py-3.5 flex items-baseline justify-between gap-4"
          >
            <dt className="text-xs font-medium text-[#64748B] shrink-0">Where</dt>
            <dd className="font-semibold text-[#0B1230] text-right">
              {meetingLocation}
            </dd>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.25, delay: 0.23 }}
            className="py-3.5 flex items-baseline justify-between gap-4"
          >
            <dt className="text-xs font-medium text-[#64748B] shrink-0">
              Hangout Partner Time
            </dt>
            <dd className="text-right">
              <span className="font-display font-extrabold text-[#0B1230] tabular-nums block">
                {durationLabel} · ₹{durationPrice}
              </span>
              <span className="text-[11px] text-[#64748B] block">
                Venue entry, court &amp; food bills separate
              </span>
            </dd>
          </motion.div>

          {happyKeyPin && (
            <motion.div
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.25, delay: 0.28 }}
              className="py-3.5 flex items-baseline justify-between gap-4"
            >
              <dt className="text-xs font-medium text-[#64748B] shrink-0">Check-In PIN</dt>
              <dd className="font-mono font-bold text-[#0A2EB8] tabular-nums">
                {happyKeyPin}
              </dd>
            </motion.div>
          )}
        </dl>

        {/* Actions */}
        <div className="space-y-3">
          {bookingId && canAutoAccept && onAutoAcceptNow ? (
            <motion.button
              type="button"
              whileHover={!autoAcceptBusy ? { scale: 1.015 } : undefined}
              whileTap={!autoAcceptBusy ? { scale: 0.97 } : undefined}
              disabled={autoAcceptBusy}
              onClick={() => {
                audio.playClick();
                onAutoAcceptNow();
              }}
              className="w-full min-h-[48px] py-3 px-6 rounded-full bg-[#0A2EB8] hover:bg-[#011C92] disabled:opacity-60 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-[0_12px_28px_-10px_rgba(10,46,184,0.65)]"
            >
              {autoAcceptBusy ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Opening Happy Key...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4 text-[#FFC83D]" />
                  <span>Auto-Accept &amp; Open Happy Key</span>
                </>
              )}
            </motion.button>
          ) : (
            <motion.button
              type="button"
              whileHover={{ scale: 1.015 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => {
                audio.playClick();
                onClose();
              }}
              className="w-full min-h-[48px] py-3 px-6 rounded-full bg-[#3BACFD] hover:bg-[#2998ea] text-[#0021A5] font-extrabold text-sm cursor-pointer transition-colors shadow-[0_12px_26px_-10px_rgba(255,200,61,0.6)]"
            >
              Done
            </motion.button>
          )}

          <div className="flex items-center justify-between gap-3 pt-1">
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => audio.playClick()}
              className="min-h-[44px] px-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[#0A2EB8] hover:underline whitespace-nowrap"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>WhatsApp Team</span>
            </a>

            <div className="flex items-center gap-3">
              {onMatchAnother && (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  onClick={() => {
                    audio.playClick();
                    onClose();
                    onMatchAnother();
                  }}
                  className="min-h-[44px] px-3 text-xs font-semibold text-[#475569] hover:text-[#0B1230] cursor-pointer whitespace-nowrap"
                >
                  Browse More
                </motion.button>
              )}
              {bookingId && canAutoAccept && onAutoAcceptNow && (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  onClick={() => {
                    audio.playClick();
                    onClose();
                  }}
                  className="min-h-[44px] px-4 rounded-full border border-[#0B1230]/15 hover:border-[#0B1230]/35 text-xs font-bold text-[#0B1230] cursor-pointer whitespace-nowrap"
                >
                  Done
                </motion.button>
              )}
            </div>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
