import React, { useState } from "react";
import { AlertCircle, CheckCircle2, Star, X } from "lucide-react";
import { BookingRecord } from "../lib/bookings";
import { submitBookingReview } from "../lib/marketplace";
import { audio } from "../utils/audio";

interface ReviewModalProps {
  booking: BookingRecord | null;
  onClose: () => void;
  onSubmitted?: () => void;
}

export default function ReviewModal({
  booking,
  onClose,
  onSubmitted,
}: ReviewModalProps) {
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  if (!booking) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    audio.playClick();
    try {
      await submitBookingReview({
        bookingId: booking.bookingId,
        seekerUid: booking.seekerUid,
        seekerName: booking.seekerName,
        partnerUid: booking.partnerUid,
        partnerId: booking.partnerId,
        rating,
        comment,
      });
      audio.playSuccess();
      setDone(true);
      onSubmitted?.();
    } catch (err: any) {
      setErrorMsg(err?.message || "Could not submit review.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#011C92]/65 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white border border-[#0A2EB8]/20 rounded-3xl max-w-md w-full shadow-2xl overflow-hidden text-[#0B1230]">
        <div className="bg-[#011C92] text-white px-5 py-4 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#FFC83D] block">
              Verified Hangout Feedback
            </span>
            <h3 className="font-display text-lg font-bold">
              Rate Your Hangout with {booking.partnerName}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {done ? (
            <div className="text-center space-y-3 py-3">
              <CheckCircle2 className="w-10 h-10 text-[#19C37D] mx-auto" />
              <h4 className="font-display text-lg font-bold">
                Thank you for reviewing!
              </h4>
              <p className="text-xs text-[#475569]">
                Your verified feedback is now published on {booking.partnerName}&apos;s profile.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="btn w-full text-xs"
              >
                Close
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="bg-[#F3F7FF] rounded-2xl p-3.5 text-xs">
                <p className="font-bold text-[#0B1230]">{booking.experienceTitle}</p>
                <p className="text-[#475569]">
                  {booking.dayLabel} at {booking.startHour} · {booking.venue}
                </p>
              </div>

              <div>
                <span className="text-xs font-bold block mb-2">
                  Your Rating ({rating}/5)
                </span>
                <div className="flex items-center gap-2">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setRating(star)}
                      className="p-1.5 rounded-lg hover:bg-[#F3F7FF] cursor-pointer"
                    >
                      <Star
                        className={`w-6 h-6 ${
                          star <= rating
                            ? "fill-[#FFC83D] text-[#FFC83D]"
                            : "text-slate-300"
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>

              <label className="block">
                <span className="text-xs font-bold block mb-1">
                  Share your experience *
                </span>
                <textarea
                  required
                  minLength={3}
                  maxLength={500}
                  rows={3}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="How was the conversation, venue coordination, and vibe?"
                  className="w-full text-xs"
                />
              </label>

              {errorMsg && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 px-5 rounded-full bg-[#FFC83D] hover:bg-[#f5bc2c] text-[#0B1230] font-extrabold text-xs cursor-pointer"
              >
                {submitting ? "Publishing Review..." : "Submit Verified Review"}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
