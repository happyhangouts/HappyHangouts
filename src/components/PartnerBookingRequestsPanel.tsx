import React, { useState } from "react";
import {
  AlertCircle,
  Calendar,
  Check,
  Clock,
  Edit3,
  MapPin,
  X,
} from "lucide-react";
import {
  BookingRequestRecord,
  respondToBookingRequestByPartner,
} from "../lib/marketplace";
import { audio } from "../utils/audio";

interface PartnerBookingRequestsPanelProps {
  requests: BookingRequestRecord[];
}

export default function PartnerBookingRequestsPanel({
  requests,
}: PartnerBookingRequestsPanelProps) {
  const [proposingId, setProposingId] = useState<string | null>(null);
  const [altDate, setAltDate] = useState("");
  const [altTime, setAltTime] = useState("");
  const [altLocation, setAltLocation] = useState("");
  const [altPrice, setAltPrice] = useState("");
  const [partnerNote, setPartnerNote] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const incomingRequests = requests.filter((r) => r.status === "REQUESTED");
  const activePipeline = requests.filter((r) =>
    ["PARTNER_ACCEPTED", "AWAITING_SEEKER_APPROVAL", "PAYMENT_PENDING"].includes(
      r.status
    )
  );

  const startProposal = (req: BookingRequestRecord) => {
    audio.playClick();
    setProposingId(req.requestId);
    setAltDate(req.requestedDate);
    setAltTime(req.requestedStartTime);
    setAltLocation(req.location);
    setAltPrice(String(req.proposedPriceInr));
    setPartnerNote("");
    setErrorMsg(null);
  };

  const handleAction = async (
    req: BookingRequestRecord,
    action: "accept" | "propose" | "decline"
  ) => {
    setErrorMsg(null);
    setBusyId(req.requestId);
    audio.playClick();
    try {
      await respondToBookingRequestByPartner({
        request: req,
        action,
        partnerNote: proposingId === req.requestId ? partnerNote : undefined,
        proposedAltDate: action === "propose" ? altDate : undefined,
        proposedAltTime: action === "propose" ? altTime : undefined,
        proposedAltLocation: action === "propose" ? altLocation : undefined,
        proposedAltPriceInr:
          action === "propose" && altPrice ? Number(altPrice) : undefined,
      });
      audio.playSuccess();
      setProposingId(null);
    } catch (err: any) {
      setErrorMsg(err?.message || "Could not update booking request.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      {errorMsg && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-xs font-semibold text-amber-950 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {incomingRequests.length > 0 && (
        <div className="space-y-3">
          <h4 className="font-display text-base font-bold text-[#0B1230]">
            New Automated Booking Requests ({incomingRequests.length})
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {incomingRequests.map((req) => {
              const isProposing = proposingId === req.requestId;
              const busy = busyId === req.requestId;
              return (
                <div
                  key={req.requestId}
                  className="bg-white border border-[#0A2EB8]/20 rounded-2xl p-5 space-y-4 shadow-xs"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="px-2.5 py-1 rounded-md bg-[#F3F7FF] text-[#0A2EB8] font-bold">
                      {req.durationMinutes} min · ₹{req.proposedPriceInr}
                    </span>
                    <span className="font-mono text-[11px] text-[#475569]">
                      {req.requestId}
                    </span>
                  </div>

                  <div>
                    <h5 className="font-display text-lg font-bold text-[#0B1230]">
                      {req.activityTitle}
                    </h5>
                    {req.womenOnlyRequested && (
                      <p className="text-xs font-bold text-[#011C92] mt-1">
                        Women-Only Session Requested
                      </p>
                    )}
                    {req.seekerNote && (
                      <p className="text-xs text-[#475569] mt-1 italic">
                        Seeker note: &ldquo;{req.seekerNote}&rdquo;
                      </p>
                    )}
                  </div>

                  <div className="bg-[#F3F7FF] rounded-xl p-3 space-y-1 text-xs">
                    <div className="flex items-center gap-2 font-bold text-[#0B1230]">
                      <Calendar className="w-3.5 h-3.5 text-[#0A2EB8]" />
                      <span>
                        {req.requestedDate} at {req.requestedStartTime} IST
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-[#475569]">
                      <MapPin className="w-3.5 h-3.5 text-[#0A2EB8]" />
                      <span>{req.location}</span>
                    </div>
                  </div>

                  {isProposing ? (
                    <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 space-y-3 text-xs">
                      <p className="font-bold text-[#0B1230]">
                        Suggest Alternative Terms to Seeker
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        <label className="block">
                          <span className="text-[11px] font-semibold block mb-1">
                            New Date
                          </span>
                          <input
                            type="date"
                            value={altDate}
                            onChange={(e) => setAltDate(e.target.value)}
                            className="w-full text-xs"
                          />
                        </label>
                        <label className="block">
                          <span className="text-[11px] font-semibold block mb-1">
                            New Time
                          </span>
                          <input
                            type="time"
                            value={altTime}
                            onChange={(e) => setAltTime(e.target.value)}
                            className="w-full text-xs"
                          />
                        </label>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <label className="block">
                          <span className="text-[11px] font-semibold block mb-1">
                            Location
                          </span>
                          <input
                            type="text"
                            value={altLocation}
                            onChange={(e) => setAltLocation(e.target.value)}
                            className="w-full text-xs"
                          />
                        </label>
                        <label className="block">
                          <span className="text-[11px] font-semibold block mb-1">
                            Price (₹)
                          </span>
                          <input
                            type="number"
                            min={99}
                            value={altPrice}
                            onChange={(e) => setAltPrice(e.target.value)}
                            className="w-full text-xs"
                          />
                        </label>
                      </div>
                      <label className="block">
                        <span className="text-[11px] font-semibold block mb-1">
                          Note for Seeker
                        </span>
                        <input
                          type="text"
                          value={partnerNote}
                          onChange={(e) => setPartnerNote(e.target.value)}
                          placeholder="e.g. Available 30 mins later at Court 2"
                          className="w-full text-xs"
                        />
                      </label>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleAction(req, "propose")}
                          className="flex-1 py-2 rounded-lg bg-[#0A2EB8] text-white font-bold cursor-pointer"
                        >
                          Send Alternative Proposal
                        </button>
                        <button
                          type="button"
                          onClick={() => setProposingId(null)}
                          className="px-3 py-2 rounded-lg bg-white border border-slate-300 font-semibold cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleAction(req, "accept")}
                        className="flex-1 py-2.5 px-3 rounded-xl bg-[#19C37D] hover:bg-[#16ad6e] text-[#0B1230] font-extrabold text-xs inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Accept</span>
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => startProposal(req)}
                        className="flex-1 py-2.5 px-3 rounded-xl bg-[#F3F7FF] border border-[#0A2EB8]/25 text-[#0A2EB8] font-bold text-xs inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Suggest Time</span>
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleAction(req, "decline")}
                        className="py-2.5 px-3 rounded-xl bg-white border border-slate-300 hover:bg-rose-50 text-[#0B1230] font-bold text-xs inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Decline</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {activePipeline.length > 0 && (
        <div className="space-y-2.5">
          <h4 className="font-display text-sm font-bold text-[#475569] uppercase tracking-wider">
            Awaiting Seeker Approval / Payment ({activePipeline.length})
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {activePipeline.map((req) => (
              <div
                key={req.requestId}
                className="bg-white border border-[#0A2EB8]/15 rounded-xl p-4 text-xs flex items-center justify-between gap-3"
              >
                <div className="space-y-0.5 min-w-0">
                  <p className="font-bold text-[#0B1230] truncate">
                    {req.activityTitle}
                  </p>
                  <p className="text-[#475569] inline-flex items-center gap-1">
                    <Clock className="w-3 h-3 text-[#0A2EB8]" />
                    <span>
                      {req.proposedAltDate || req.requestedDate} ·{" "}
                      {req.proposedAltTime || req.requestedStartTime} · ₹
                      {req.proposedAltPriceInr ?? req.proposedPriceInr}
                    </span>
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-md bg-[#F3F7FF] text-[#0A2EB8] font-extrabold text-[10px] uppercase shrink-0">
                  {req.status.replace(/_/g, " ")}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
