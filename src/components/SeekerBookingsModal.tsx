import React, { useEffect, useState } from "react";
import { Calendar, Check, Clock, Key, MapPin, ShieldCheck, X } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import {
  BookingRecord,
  subscribeSeekerBookings,
  updateBookingStatus,
} from "../lib/bookings";
import {
  BookingRequestRecord,
  respondToProposalBySeeker,
  subscribeSeekerBookingRequests,
} from "../lib/marketplace";
import { NotificationRecord, subscribeMyNotifications } from "../lib/notifications";
import NotificationsCenter from "./NotificationsCenter";
import { audio } from "../utils/audio";

interface SeekerBookingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function SeekerBookingsModal({
  isOpen,
  onClose,
}: SeekerBookingsModalProps) {
  const { firebaseUser, userProfile } = useAuth();
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [requests, setRequests] = useState<BookingRequestRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [cancelMessage, setCancelMessage] = useState<string | null>(null);
  const [busyReqId, setBusyReqId] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !firebaseUser) return;
    const unsubBookings = subscribeSeekerBookings(firebaseUser.uid, setBookings);
    const unsubReqs = subscribeSeekerBookingRequests(firebaseUser.uid, setRequests);
    const unsubNotifs = subscribeMyNotifications(firebaseUser.uid, setNotifications);
    return () => {
      unsubBookings();
      unsubReqs();
      unsubNotifs();
    };
  }, [isOpen, firebaseUser]);

  if (!isOpen) return null;

  const handleProposalDecision = async (
    req: BookingRequestRecord,
    decision: "approve" | "cancel"
  ) => {
    setCancelMessage(null);
    setBusyReqId(req.requestId);
    audio.playClick();
    try {
      await respondToProposalBySeeker({ request: req, decision });
      audio.playSuccess();
      setCancelMessage(
        decision === "approve"
          ? `Terms approved for ${req.activityTitle}. Request moved to Payment Pending.`
          : `Request ${req.requestId} cancelled and held slot released.`
      );
    } catch (err: any) {
      setCancelMessage(err?.message || "Could not update request.");
    } finally {
      setBusyReqId(null);
    }
  };

  const handleCancelBooking = async (b: BookingRecord) => {
    setCancelMessage(null);
    audio.playClick();
    if (b.status === "checked_in") {
      setCancelMessage("You can't cancel last hour — this hangout is already active.");
      return;
    }
    await updateBookingStatus(
      b.bookingId,
      "cancelled",
      "Cancelled by seeker >= 1hr prior"
    );
    setCancelMessage(`Booking ${b.bookingId} cancelled with ₹0 fee.`);
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#011C92]/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="bg-white border border-[#0A2EB8]/20 rounded-3xl max-w-2xl w-full shadow-2xl overflow-hidden max-h-[90vh] flex flex-col my-auto text-[#0B1230]">
        <div className="bg-[#011C92] text-white px-5 py-4 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#FFC83D] block">
              {userProfile?.name} · {userProfile?.city}
            </span>
            <h3 className="font-serif text-xl font-bold">
              My Requests, Notifications &amp; Bookings
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {cancelMessage && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-xs font-bold text-[#0B1230]">
              {cancelMessage}
            </div>
          )}

          <NotificationsCenter
            notifications={notifications}
            title="Recent Notifications"
          />

          {requests.length > 0 && (
            <div className="space-y-2.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#0A2EB8]">
                Active &amp; Recent Booking Requests ({requests.length})
              </h4>
              {requests.map((req) => {
                const canApprove =
                  req.status === "PARTNER_ACCEPTED" ||
                  req.status === "AWAITING_SEEKER_APPROVAL";
                const canCancel =
                  req.status === "REQUESTED" ||
                  req.status === "PARTNER_ACCEPTED" ||
                  req.status === "AWAITING_SEEKER_APPROVAL";
                const finalDate = req.proposedAltDate || req.requestedDate;
                const finalTime = req.proposedAltTime || req.requestedStartTime;
                const finalPrice = req.proposedAltPriceInr ?? req.proposedPriceInr;

                return (
                  <div
                    key={req.requestId}
                    className="bg-[#F3F7FF] border border-[#0A2EB8]/15 rounded-2xl p-4 space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold uppercase text-[#0A2EB8]">
                        {req.status.replace(/_/g, " ")}
                      </span>
                      <span className="font-bold tabular-nums">
                        ₹{finalPrice} · {req.durationMinutes} min
                      </span>
                    </div>
                    <p className="font-serif text-base font-bold text-[#0B1230]">
                      {req.activityTitle}
                    </p>
                    <p className="text-[#475569]">
                      {finalDate} at {finalTime} IST · {req.proposedAltLocation || req.location}
                    </p>
                    {req.partnerNote && (
                      <p className="italic text-[#0B1230]">
                        Partner note: &ldquo;{req.partnerNote}&rdquo;
                      </p>
                    )}
                    {(canApprove || canCancel) && (
                      <div className="flex flex-wrap gap-2 pt-2 border-t border-[#0A2EB8]/10">
                        {canApprove && (
                          <button
                            type="button"
                            disabled={busyReqId === req.requestId}
                            onClick={() => handleProposalDecision(req, "approve")}
                            className="px-3 py-1.5 rounded-lg bg-[#19C37D] text-[#0B1230] font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Approve Terms</span>
                          </button>
                        )}
                        {canCancel && (
                          <button
                            type="button"
                            disabled={busyReqId === req.requestId}
                            onClick={() => handleProposalDecision(req, "cancel")}
                            className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-rose-50 font-bold cursor-pointer"
                          >
                            Cancel &amp; Release Slot
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {bookings.length === 0 && requests.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#0B1230]/70">
              You haven&apos;t booked any experience yet. Pick one of our verified Hangout Partners — starting at ₹99 for 30 min, ₹199 for 1 hr, and ₹449 for 2 hrs!
            </div>
          ) : bookings.length > 0 ? (
            <div className="space-y-3">
              {bookings.map((b) => (
                <div
                  key={b.bookingId}
                  className="bg-[#F3F7FF] border border-[#0A2EB8]/15 rounded-2xl p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold uppercase text-[#0A2EB8]">
                      {b.status === "pending"
                        ? "Awaiting Partner Confirmation"
                        : b.status === "accepted" || b.status === "CONFIRMED"
                        ? "Confirmed · Ready to Meet"
                        : `Status: ${b.status}`}
                    </span>
                    <span className="font-mono font-bold text-[#0B1230] flex items-center gap-1 tabular-nums">
                      <Key className="w-3.5 h-3.5 text-[#0A2EB8]" />
                      PIN: {b.happyKeyPin}
                    </span>
                  </div>

                  <div>
                    <h4 className="font-serif text-lg font-bold text-[#0B1230]">
                      {b.experienceTitle}
                    </h4>
                    <p className="text-xs text-[#0B1230]/75 mt-0.5">
                      {b.womenOnly
                        ? `Female Hangout Partner: ${b.partnerName}`
                        : `Hangout Partner: ${b.partnerName}`}{" "}
                      · ₹{b.chargedPriceInr} · {b.durationLabel}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-3 text-xs text-[#0B1230]/75">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-[#0A2EB8]" />
                      {b.dayLabel} at {b.startHour}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-[#0A2EB8]" />
                      {b.venue}
                    </span>
                  </div>

                  {["pending", "accepted"].includes(b.status) && (
                    <div className="pt-2 border-t border-[#0A2EB8]/10 flex items-center justify-between gap-2">
                      <span className="text-[11px] text-[#0B1230]/65 flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        No last-hour cancellations allowed
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCancelBooking(b)}
                        className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-rose-50 text-xs font-bold cursor-pointer"
                      >
                        Cancel Spot
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : null}

          <div className="p-3 rounded-xl bg-white border border-[#0A2EB8]/15 text-[11px] text-[#0B1230]/70 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#19C37D] shrink-0" />
            <span>
              Share your Happy Key PIN only when you meet your verified Hangout Partner at the public venue.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
