import React from "react";
import { X, CheckCircle2, MessageCircle, Sparkles, Loader2 } from "lucide-react";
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
    <div className="fixed inset-0 z-50 bg-[#0B1230]/60 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
      <motion.div
        initial={{ opacity: 0, scale: 0.97, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, y: 10 }}
        transition={{ duration: 0.18 }}
        className="bg-white border border-[#0B1230]/10 rounded-3xl max-w-md w-full shadow-[0_32px_80px_-24px_rgba(1,28,146,0.4)] p-7 sm:p-9 relative my-auto text-[#0B1230] space-y-7"
      >
        {/* Minimal Header */}
        <button
          type="button"
          onClick={() => {
            audio.playClick();
            onClose();
          }}
          className="absolute top-5 right-5 w-11 h-11 rounded-full hover:bg-[#F3F7FF] text-[#475569] hover:text-[#0B1230] flex items-center justify-center transition-colors cursor-pointer"
          aria-label="Close"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="space-y-3 pr-8">
          <div className="w-11 h-11 rounded-full bg-[#19C37D]/15 text-[#108A54] flex items-center justify-center">
            <CheckCircle2 className="w-5 h-5" />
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

        {/* Clean Hairline Summary (Zero nested cards) */}
        <dl className="border-y border-[#0B1230]/10 divide-y divide-[#0B1230]/8 text-sm">
          <div className="py-3.5 flex items-baseline justify-between gap-4">
            <dt className="text-xs font-medium text-[#64748B] shrink-0">Experience</dt>
            <dd className="font-semibold text-[#0B1230] text-right truncate">
              {companion.experienceTitle}
            </dd>
          </div>

          <div className="py-3.5 flex items-baseline justify-between gap-4">
            <dt className="text-xs font-medium text-[#64748B] shrink-0">When</dt>
            <dd className="font-semibold text-[#0B1230] text-right">
              {meetingDate} · {meetingTime}
            </dd>
          </div>

          <div className="py-3.5 flex items-baseline justify-between gap-4">
            <dt className="text-xs font-medium text-[#64748B] shrink-0">Where</dt>
            <dd className="font-semibold text-[#0B1230] text-right">
              {meetingLocation}
            </dd>
          </div>

          <div className="py-3.5 flex items-baseline justify-between gap-4">
            <dt className="text-xs font-medium text-[#64748B] shrink-0">
              Companion Time
            </dt>
            <dd className="text-right">
              <span className="font-display font-extrabold text-[#0B1230] tabular-nums block">
                {durationLabel} · ₹{durationPrice}
              </span>
              <span className="text-[11px] text-[#64748B] block">
                Venue entry, court &amp; food bills separate
              </span>
            </dd>
          </div>

          {happyKeyPin && (
            <div className="py-3.5 flex items-baseline justify-between gap-4">
              <dt className="text-xs font-medium text-[#64748B] shrink-0">Check-In PIN</dt>
              <dd className="font-mono font-bold text-[#0A2EB8] tabular-nums">
                {happyKeyPin}
              </dd>
            </div>
          )}
        </dl>

        {/* Actions */}
        <div className="space-y-3">
          {bookingId && canAutoAccept && onAutoAcceptNow ? (
            <button
              type="button"
              disabled={autoAcceptBusy}
              onClick={() => {
                audio.playClick();
                onAutoAcceptNow();
              }}
              className="w-full min-h-[48px] py-3 px-6 rounded-full bg-[#0A2EB8] hover:bg-[#011C92] disabled:opacity-60 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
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
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                audio.playClick();
                onClose();
              }}
              className="w-full min-h-[48px] py-3 px-6 rounded-full bg-[#FFC83D] hover:bg-[#f5bc2c] text-[#0B1230] font-extrabold text-sm cursor-pointer transition-colors"
            >
              Done
            </button>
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
                <button
                  type="button"
                  onClick={() => {
                    audio.playClick();
                    onClose();
                    onMatchAnother();
                  }}
                  className="min-h-[44px] px-3 text-xs font-semibold text-[#475569] hover:text-[#0B1230] cursor-pointer whitespace-nowrap"
                >
                  Browse More
                </button>
              )}
              {bookingId && canAutoAccept && onAutoAcceptNow && (
                <button
                  type="button"
                  onClick={() => {
                    audio.playClick();
                    onClose();
                  }}
                  className="min-h-[44px] px-4 rounded-full border border-[#0B1230]/15 hover:border-[#0B1230]/35 text-xs font-bold text-[#0B1230] cursor-pointer whitespace-nowrap"
                >
                  Done
                </button>
              )}
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
