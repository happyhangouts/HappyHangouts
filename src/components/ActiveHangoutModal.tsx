import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { X } from "lucide-react";
import { BookingRecord } from "../lib/bookings";
import {
  HangoutSessionRecord,
  subscribeHangoutSession,
} from "../lib/hangoutSessions";
import BlueLightBeacon from "./BlueLightBeacon";
import ActiveHangoutPanel from "./ActiveHangoutPanel";
import { LOGO_IMAGE_PATH } from "./HappyHangoutsLogo";

interface ActiveHangoutModalProps {
  isOpen: boolean;
  booking: BookingRecord | null;
  initialSession: HangoutSessionRecord | null;
  role: "seeker" | "partner";
  actorName: string;
  alreadyReviewed?: boolean;
  onClose: () => void;
  onOpenReview?: (booking: BookingRecord) => void;
  onOpenChat?: (booking: BookingRecord) => void;
}

export default function ActiveHangoutModal({
  isOpen,
  booking,
  initialSession,
  role,
  actorName,
  alreadyReviewed = false,
  onClose,
  onOpenReview,
  onOpenChat,
}: ActiveHangoutModalProps) {
  const [session, setSession] = useState<HangoutSessionRecord | null>(
    initialSession
  );

  useEffect(() => {
    setSession(initialSession);
  }, [initialSession]);

  useEffect(() => {
    if (!isOpen || !booking?.bookingId) return;
    return subscribeHangoutSession(booking.bookingId, (s) => {
      if (s) setSession(s);
    });
  }, [isOpen, booking?.bookingId]);

  const showModal = Boolean(isOpen && booking && session);
  const isCompleted = session?.status === "COMPLETED";
  const isCancelled =
    session?.status === "CANCELLED" || session?.status === "EXPIRED";
  const isDisputed = session?.status === "DISPUTED";
  const isEndRequested = session?.status === "END_REQUESTED";

  const beaconState = isCompleted
    ? "completed"
    : isCancelled
    ? "stopped"
    : session?.blueLightActive
    ? "active"
    : "pending";

  return (
    <AnimatePresence>
      {showModal && booking && session && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[65] bg-[#011C92]/75 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4 overflow-y-auto"
        >
          <motion.div
            initial={{ opacity: 0, y: 28, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.96 }}
            transition={{ type: "spring", stiffness: 360, damping: 30 }}
            className="bg-[#F5F8FF] border border-[#0A2EB8]/20 rounded-t-3xl sm:rounded-3xl max-w-lg w-full shadow-2xl overflow-hidden text-[#0B1230] max-h-[94vh] flex flex-col"
          >
        <div className="bg-gradient-to-br from-[#011C92] via-[#0A2EB8] to-[#011C92] text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={LOGO_IMAGE_PATH}
              alt="Happy Hangouts"
              className="w-10 h-10 rounded-xl object-cover border border-white/50 bg-white shrink-0"
            />
            <BlueLightBeacon state={beaconState} size="md" />
            <div className="min-w-0">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#3DAAFC] block">
                {isCompleted
                  ? "Hangout Completed · Safe check-in Off"
                  : isDisputed
                  ? "Disputed · Under Admin Review"
                  : isEndRequested
                  ? "End Hangout Requested"
                  : "● HANGOUT ACTIVE · Live Verified"}
              </span>
              <h3 className="font-display text-lg font-extrabold text-white truncate">
                {session.activityTitle}
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer shrink-0"
            aria-label="Close Active Hangout Screen"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto">
          <ActiveHangoutPanel
            booking={booking}
            initialSession={session}
            role={role}
            actorName={actorName}
            alreadyReviewed={alreadyReviewed}
            embedded={false}
            onClose={onClose}
            onOpenReview={onOpenReview}
            onOpenChat={onOpenChat}
          />
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
