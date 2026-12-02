import React from "react";
import { X } from "lucide-react";
import { BookingRecord } from "../lib/bookings";
import BlueLightFeedbackForm from "./BlueLightFeedbackForm";

interface ReviewModalProps {
  booking: BookingRecord | null;
  role?: "seeker" | "partner";
  actorName?: string;
  onClose: () => void;
  onSubmitted?: () => void;
}

export default function ReviewModal({
  booking,
  role = "seeker",
  actorName,
  onClose,
  onSubmitted,
}: ReviewModalProps) {
  if (!booking) return null;

  const isPartner = role === "partner";
  const peerDisplayName = isPartner ? booking.seekerName : booking.partnerName;

  return (
    <div className="fixed inset-0 z-50 bg-[#011C92]/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="bg-white border border-[#3DAAFC]/35 rounded-3xl max-w-md w-full shadow-[0_28px_70px_-15px_rgba(1,28,146,0.55)] overflow-hidden text-[#0B1230] my-auto">
        <div className="hh-dark-grid text-white px-5 py-4 flex items-center justify-between gap-3 border-b border-white/10">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-widest text-[#7DD3FC]">
              <span className="w-2 h-2 rounded-full bg-[#3DAAFC] shadow-[0_0_8px_#3DAAFC]" />
              1–5 Blue Lights Feedback
            </span>
            <h3 className="font-display text-lg font-extrabold truncate mt-0.5">
              How lit was your hangout with {peerDisplayName}?
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close feedback modal"
            className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer shrink-0 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          <div className="bg-[#F3F7FF] border border-[#0A2EB8]/12 rounded-2xl px-4 py-3 flex items-center justify-between gap-3 text-xs">
            <div className="min-w-0">
              <p className="font-extrabold text-[#0B1230] truncate">
                {booking.experienceTitle}
              </p>
              <p className="text-[#475569] truncate">
                {booking.dayLabel} · {booking.startHour} · {booking.venue}
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-lg bg-white border border-[#0A2EB8]/15 text-[11px] font-bold text-[#0A2EB8] shrink-0">
              {booking.durationLabel}
            </span>
          </div>

          <BlueLightFeedbackForm
            booking={booking}
            role={role}
            actorName={actorName}
            onSubmitted={onSubmitted}
            onDoneAction={onClose}
            doneActionLabel="Back to Happy Hangouts"
          />
        </div>
      </div>
    </div>
  );
}
