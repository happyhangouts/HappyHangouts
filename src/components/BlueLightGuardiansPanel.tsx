import React, { useState } from "react";
import {
  CheckCircle2,
  Mail,
  MapPin,
  Navigation,
  PhoneCall,
  Radio,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import {
  GuardianDispatchRecord,
  respondToGuardianSosDispatch,
} from "../lib/hangoutSessions";
import { audio } from "../utils/audio";

interface BlueLightGuardiansPanelProps {
  dispatches: GuardianDispatchRecord[];
  compact?: boolean;
}

const ZONE_META: Record<
  GuardianDispatchRecord["distanceZone"],
  { label: string; badgeClass: string }
> = {
  SAME_HUB: {
    label: "Same Hub · Closest",
    badgeClass: "bg-rose-600 text-white",
  },
  SAME_CITY: {
    label: "Same City · Nearby",
    badgeClass: "bg-amber-400 text-[#0B1230]",
  },
  NCR_BACKUP: {
    label: "Delhi NCR Guardian",
    badgeClass: "bg-[#3DAAFC]/20 text-[#011C92]",
  },
};

export default function BlueLightGuardiansPanel({
  dispatches,
  compact = false,
}: BlueLightGuardiansPanelProps) {
  const [notesById, setNotesById] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const urgentDispatches = dispatches.filter(
    (d) => d.status === "ACTIVE" || d.status === "RESPONDING"
  );
  const resolvedDispatches = dispatches.filter((d) => d.status === "RESOLVED");

  if (compact && urgentDispatches.length === 0) {
    return null;
  }

  const handleAction = async (
    dispatch: GuardianDispatchRecord,
    status: "RESPONDING" | "RESOLVED"
  ) => {
    setBusyId(dispatch.dispatchId);
    setErrorMsg(null);
    audio.playBeacon();
    try {
      await respondToGuardianSosDispatch({
        dispatch,
        status,
        note:
          notesById[dispatch.dispatchId]?.trim() ||
          (status === "RESPONDING"
            ? "Blue Light Guardian responding — reaching your venue now."
            : "Confirmed safe on site."),
      });
    } catch (err: any) {
      setErrorMsg(err?.message || "Could not update SOS response status.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div
      className={`rounded-2xl border overflow-hidden ${
        urgentDispatches.length > 0
          ? "bg-rose-50/90 border-2 border-rose-400 shadow-lg"
          : "bg-white border-[#0A2EB8]/15"
      }`}
    >
      <div
        className={`px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 ${
          urgentDispatches.length > 0
            ? "bg-rose-600 text-white"
            : "bg-[#F3F7FF] border-b border-[#0A2EB8]/10 text-[#0B1230]"
        }`}
      >
        <div className="flex items-center gap-2.5">
          {urgentDispatches.length > 0 ? (
            <ShieldAlert className="w-5 h-5 text-white animate-pulse shrink-0" />
          ) : (
            <ShieldCheck className="w-5 h-5 text-[#0A2EB8] shrink-0" />
          )}
          <div>
            <p className="font-display text-sm sm:text-base font-extrabold leading-tight">
              Blue Light Guardians · Nearby SOS Radar
            </p>
            <p
              className={`text-[11px] ${
                urgentDispatches.length > 0 ? "text-rose-100" : "text-[#475569]"
              }`}
            >
              Verified local responders receive live GPS location &amp; verified contact details when someone triggers SOS nearby.
            </p>
          </div>
        </div>
        <span
          className={`px-3 py-1 rounded-full text-[11px] font-extrabold uppercase tracking-wide ${
            urgentDispatches.length > 0
              ? "bg-white text-rose-700"
              : "bg-white border border-[#0A2EB8]/20 text-[#0A2EB8]"
          }`}
        >
          {urgentDispatches.length > 0
            ? `${urgentDispatches.length} Active SOS Nearby`
            : "Radar Clear · On Standby"}
        </span>
      </div>

      {errorMsg && (
        <div className="mx-4 mt-3 px-3 py-2 rounded-xl bg-white border border-rose-300 text-xs font-bold text-rose-700">
          {errorMsg}
        </div>
      )}

      {dispatches.length === 0 ? (
        <div className="p-6 text-center text-xs text-[#475569]">
          No nearby SOS dispatches right now. As a verified Blue Light Guardian, if a Seeker or Partner near your hub triggers SOS, their live coordinates and phone contact will appear here instantly.
        </div>
      ) : (
        <div className="p-4 sm:p-5 space-y-4">
          {urgentDispatches.map((d) => {
            const zone = ZONE_META[d.distanceZone] || ZONE_META.NCR_BACKUP;
            const busy = busyId === d.dispatchId;
            const mapHref =
              d.lat !== undefined && d.lng !== undefined
                ? `https://www.google.com/maps?q=${d.lat},${d.lng}`
                : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                    `${d.venue}, ${d.city}`
                  )}`;
            const timeLabel = d.createdAt?.toMillis?.()
              ? new Date(d.createdAt.toMillis()).toLocaleTimeString("en-IN", {
                  hour: "2-digit",
                  minute: "2-digit",
                })
              : "Just now";

            return (
              <div
                key={d.dispatchId}
                className="bg-white border-2 border-rose-300 rounded-2xl p-4 space-y-3.5 shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${zone.badgeClass}`}
                    >
                      {zone.label}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                        d.status === "RESPONDING"
                          ? "bg-[#19C37D] text-[#0B1230]"
                          : "bg-rose-100 text-rose-800"
                      }`}
                    >
                      {d.status === "RESPONDING"
                        ? "You Are Responding"
                        : "Urgent · Needs Check-In"}
                    </span>
                    <span className="text-[11px] font-mono text-[#475569]">
                      {timeLabel}
                    </span>
                  </div>
                  <span className="text-xs font-extrabold text-[#0B1230]">
                    {d.reporterName} ({d.reporterRole === "seeker" ? "Seeker" : "Partner"})
                  </span>
                </div>

                <div className="rounded-xl bg-rose-50/70 border border-rose-200 p-3 space-y-1.5 text-xs">
                  <p className="font-bold text-[#0B1230] flex items-start gap-1.5">
                    <MapPin className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <span>
                      {d.venue} ({d.city})
                    </span>
                  </p>
                  <p className="text-rose-950 font-medium pl-5">
                    “{d.details}”
                  </p>
                  {d.lat !== undefined && d.lng !== undefined && (
                    <p className="text-[11px] font-mono text-[#475569] pl-5">
                      GPS: {d.lat.toFixed(5)}, {d.lng.toFixed(5)}
                    </p>
                  )}
                </div>

                {/* Shared Contact & Map Actions */}
                <div className="flex flex-wrap gap-2">
                  <a
                    href={mapHref}
                    target="_blank"
                    rel="noreferrer"
                    className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#011C92] hover:bg-[#0A2EB8] text-white text-xs font-extrabold inline-flex items-center gap-1.5"
                  >
                    <Navigation className="w-3.5 h-3.5 text-[#3DAAFC]" />
                    <span>
                      {d.lat !== undefined && d.lng !== undefined
                        ? "Open Live GPS Location"
                        : "Open Venue on Maps"}
                    </span>
                  </a>

                  {d.reporterPhone && (
                    <a
                      href={`tel:${d.reporterPhone}`}
                      className="min-h-[40px] px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5"
                    >
                      <PhoneCall className="w-3.5 h-3.5" />
                      <span>Call {d.reporterName.split(" ")[0]} ({d.reporterPhone})</span>
                    </a>
                  )}

                  {d.emergencyContact && (
                    <a
                      href={`tel:${d.emergencyContact}`}
                      className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white border border-rose-300 text-rose-900 text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      <PhoneCall className="w-3.5 h-3.5 text-rose-600" />
                      <span>Emergency Contact ({d.emergencyContact})</span>
                    </a>
                  )}

                  {d.reporterEmail && (
                    <a
                      href={`mailto:${d.reporterEmail}`}
                      className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#F3F7FF] border border-[#0A2EB8]/20 text-[#011C92] text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>{d.reporterEmail}</span>
                    </a>
                  )}
                </div>

                {/* Guardian Response Controls */}
                <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    maxLength={200}
                    value={notesById[d.dispatchId] ?? d.guardianNote ?? ""}
                    onChange={(e) =>
                      setNotesById((prev) => ({
                        ...prev,
                        [d.dispatchId]: e.target.value,
                      }))
                    }
                    placeholder="Quick note to reporter (e.g. Heading to Gate 2 now, 4 mins away)"
                    className="flex-1 text-xs"
                  />
                  <div className="flex flex-wrap gap-2">
                    {d.status !== "RESPONDING" && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleAction(d, "RESPONDING")}
                        className="min-h-[40px] px-4 py-2 rounded-xl bg-[#19C37D] hover:bg-[#15ad6e] text-[#0B1230] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Radio className="w-3.5 h-3.5" />
                        <span>
                          {busy ? "Sending..." : "I'm Responding — On My Way"}
                        </span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleAction(d, "RESOLVED")}
                      className="min-h-[40px] px-4 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-[#0B1230] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#19C37D]" />
                      <span>Mark Safe / Resolved</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}

          {!compact && resolvedDispatches.length > 0 && (
            <div className="pt-2 border-t border-slate-200 space-y-2">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#475569]">
                Recent Resolved Guardian Dispatches ({resolvedDispatches.length})
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {resolvedDispatches.slice(0, 4).map((d) => (
                  <div
                    key={d.dispatchId}
                    className="p-3 rounded-xl bg-[#F9FBFF] border border-slate-200 text-xs flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-[#0B1230] truncate">
                        {d.reporterName} · {d.venue}
                      </p>
                      <p className="text-[11px] text-[#475569] truncate">
                        {d.guardianNote || d.details}
                      </p>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold shrink-0">
                      RESOLVED
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
