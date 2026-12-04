import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  Lock,
  Plus,
  Repeat,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import {
  AvailabilitySlotStatus,
  PartnerAvailabilitySlotRecord,
  PartnerProfileRecord,
  createAvailabilitySlot,
  deleteAvailabilitySlot,
  generateRecurringAvailabilitySlots,
  toggleAvailabilitySlotStatus,
} from "../lib/partners";
import { audio } from "../utils/audio";
import WeeklyAvailabilityGrid from "./WeeklyAvailabilityGrid";

const WEEKDAY_CHOICES = [
  { day: 1, label: "Mon" },
  { day: 2, label: "Tue" },
  { day: 3, label: "Wed" },
  { day: 4, label: "Thu" },
  { day: 5, label: "Fri" },
  { day: 6, label: "Sat" },
  { day: 0, label: "Sun" },
];

function getTodayIsoDate(): string {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

interface PartnerAvailabilityTabProps {
  partnerProfile: PartnerProfileRecord | null;
  partnerUid: string;
  slots: PartnerAvailabilitySlotRecord[];
  onGoToProfile: () => void;
}

export default function PartnerAvailabilityTab({
  partnerProfile,
  partnerUid,
  slots,
  onGoToProfile,
}: PartnerAvailabilityTabProps) {
  const [singleDate, setSingleDate] = useState(getTodayIsoDate());
  const [singleStart, setSingleStart] = useState("07:00");
  const [singleEnd, setSingleEnd] = useState("09:00");
  const [singleStatus, setSingleStatus] = useState<"AVAILABLE" | "BLOCKED">("AVAILABLE");

  // Weekly batch generator state
  const [selectedDays, setSelectedDays] = useState<number[]>([6, 0]);
  const [recStart, setRecStart] = useState("07:00");
  const [recEnd, setRecEnd] = useState("09:00");
  const [weeksAhead, setWeeksAhead] = useState(2);

  // Filter
  const [statusFilter, setStatusFilter] = useState<"ALL" | AvailabilitySlotStatus>("ALL");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const filteredSlots = useMemo(() => {
    const today = getTodayIsoDate();
    return slots.filter((s) => {
      if (s.date < today) return false;
      if (statusFilter !== "ALL" && s.status !== statusFilter) return false;
      return true;
    });
  }, [slots, statusFilter]);

  const counts = useMemo(() => {
    const today = getTodayIsoDate();
    const upcoming = slots.filter((s) => s.date >= today);
    return {
      total: upcoming.length,
      available: upcoming.filter((s) => s.status === "AVAILABLE").length,
      reserved: upcoming.filter((s) => s.status === "HELD" || s.status === "BOOKED").length,
      blocked: upcoming.filter((s) => s.status === "BLOCKED").length,
    };
  }, [slots]);

  if (!partnerProfile) {
    return (
      <div className="bg-white border border-[#0A2EB8]/15 rounded-2xl p-8 text-center space-y-3">
        <Calendar className="w-9 h-9 text-[#0A2EB8]/50 mx-auto" />
        <h3 className="font-display text-xl font-bold text-[#0B1230]">
          Submit Your Partner Application First
        </h3>
        <p className="text-xs text-[#475569] max-w-md mx-auto leading-relaxed">
          Complete your Hangout Partner profile &amp; KYC details first so we can link your availability calendar slots to your Partner ID.
        </p>
        <button
          type="button"
          onClick={onGoToProfile}
          className="px-5 py-2.5 rounded-full bg-[#FFC83D] hover:bg-[#f5bc2c] text-[#0B1230] font-bold text-xs cursor-pointer"
        >
          Open Partner Profile &amp; KYC →
        </button>
      </div>
    );
  }

  const handleAddSingleSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    setErrorMsg(null);
    audio.playClick();
    try {
      const created = await createAvailabilitySlot({
        partnerId: partnerProfile.partnerId,
        partnerUid,
        date: singleDate,
        startTime: singleStart,
        endTime: singleEnd,
        isRecurring: false,
        status: singleStatus,
        existingSlots: slots,
      });
      audio.playSuccess();
      setNotice(
        `Added ${created.status} slot for ${created.date} (${created.startTime}–${created.endTime} IST).`
      );
    } catch (err: any) {
      setErrorMsg(err?.message || "Could not create availability slot.");
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateRecurring = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    setErrorMsg(null);
    audio.playClick();
    try {
      const res = await generateRecurringAvailabilitySlots({
        partnerId: partnerProfile.partnerId,
        partnerUid,
        selectedDays,
        startTime: recStart,
        endTime: recEnd,
        weeksAhead,
        existingSlots: slots,
      });
      audio.playSuccess();
      setNotice(
        `Generated ${res.createdCount} recurring slots${
          res.skippedCount > 0 ? ` (${res.skippedCount} skipped due to overlap)` : ""
        }.`
      );
    } catch (err: any) {
      setErrorMsg(err?.message || "Could not generate recurring schedule.");
    } finally {
      setBusy(false);
    }
  };

  const toggleDayChoice = (dayNum: number) => {
    audio.playClick();
    setSelectedDays((prev) =>
      prev.includes(dayNum) ? prev.filter((d) => d !== dayNum) : [...prev, dayNum]
    );
  };

  const handleToggleBlock = async (slot: PartnerAvailabilitySlotRecord) => {
    setErrorMsg(null);
    setNotice(null);
    audio.playClick();
    try {
      await toggleAvailabilitySlotStatus(slot);
    } catch (err: any) {
      setErrorMsg(err?.message || "Could not update slot.");
    }
  };

  const handleDeleteSlot = async (slot: PartnerAvailabilitySlotRecord) => {
    setErrorMsg(null);
    setNotice(null);
    audio.playClick();
    try {
      await deleteAvailabilitySlot(slot);
    } catch (err: any) {
      setErrorMsg(err?.message || "Could not delete slot.");
    }
  };

  return (
    <div className="space-y-6">
      {errorMsg && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 text-xs font-semibold text-amber-950 flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {notice && (
        <div className="p-4 rounded-2xl bg-[#19C37D]/15 border border-[#19C37D] text-xs font-semibold text-[#0B1230] flex items-start gap-2.5">
          <CheckCircle2 className="w-4 h-4 text-[#19C37D] shrink-0 mt-0.5" />
          <span>{notice}</span>
        </div>
      )}

      {/* Visual Clickable Weekly Grid */}
      <WeeklyAvailabilityGrid
        partnerId={partnerProfile.partnerId}
        partnerUid={partnerUid}
        slots={slots}
      />

      {/* Forms Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Add Specific Date Slot */}
        <form
          onSubmit={handleAddSingleSlot}
          className="bg-white border border-[#0A2EB8]/15 rounded-2xl p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-center gap-2 border-b border-[#0B1230]/8 pb-3">
            <Plus className="w-4 h-4 text-[#0A2EB8]" />
            <h3 className="font-display text-lg font-bold text-[#0B1230]">
              Add Single Date Slot (IST)
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#0B1230] mb-1">Date *</label>
              <input
                type="date"
                required
                min={getTodayIsoDate()}
                value={singleDate}
                onChange={(e) => setSingleDate(e.target.value)}
                className="w-full"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#0B1230] mb-1">Status *</label>
              <select
                value={singleStatus}
                onChange={(e) =>
                  setSingleStatus(e.target.value as "AVAILABLE" | "BLOCKED")
                }
                className="w-full"
              >
                <option value="AVAILABLE">Available for Bookings</option>
                <option value="BLOCKED">Blocked / Unavailable</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#0B1230] mb-1">
                Start Time *
              </label>
              <input
                type="time"
                required
                value={singleStart}
                onChange={(e) => setSingleStart(e.target.value)}
                className="w-full"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#0B1230] mb-1">
                End Time *
              </label>
              <input
                type="time"
                required
                value={singleEnd}
                onChange={(e) => setSingleEnd(e.target.value)}
                className="w-full"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 px-5 rounded-full bg-[#0A2EB8] hover:bg-[#011C92] text-white font-bold text-xs cursor-pointer disabled:opacity-60"
          >
            {busy ? "Adding..." : "Add Slot to Calendar"}
          </button>
        </form>

        {/* Weekly Recurring Generator */}
        <form
          onSubmit={handleGenerateRecurring}
          className="bg-white border border-[#0A2EB8]/15 rounded-2xl p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-center gap-2 border-b border-[#0B1230]/8 pb-3">
            <Repeat className="w-4 h-4 text-[#0A2EB8]" />
            <h3 className="font-display text-lg font-bold text-[#0B1230]">
              Weekly Recurring Schedule Builder
            </h3>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#0B1230] mb-1.5">
              Select Weekdays
            </label>
            <div className="flex flex-wrap gap-1.5">
              {WEEKDAY_CHOICES.map((w) => {
                const active = selectedDays.includes(w.day);
                return (
                  <button
                    key={w.day}
                    type="button"
                    onClick={() => toggleDayChoice(w.day)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                      active
                        ? "bg-[#0A2EB8] text-white border-[#0A2EB8]"
                        : "bg-[#F3F7FF] text-[#0B1230] border-[#0A2EB8]/15"
                    }`}
                  >
                    {w.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#0B1230] mb-1">Start</label>
              <input
                type="time"
                required
                value={recStart}
                onChange={(e) => setRecStart(e.target.value)}
                className="w-full"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#0B1230] mb-1">End</label>
              <input
                type="time"
                required
                value={recEnd}
                onChange={(e) => setRecEnd(e.target.value)}
                className="w-full"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#0B1230] mb-1">Weeks</label>
              <select
                value={weeksAhead}
                onChange={(e) => setWeeksAhead(Number(e.target.value))}
                className="w-full"
              >
                <option value={1}>1 Week</option>
                <option value={2}>2 Weeks</option>
                <option value={3}>3 Weeks</option>
                <option value={4}>4 Weeks</option>
              </select>
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 px-5 rounded-full bg-[#FFC83D] hover:bg-[#f5bc2c] text-[#0B1230] font-extrabold text-xs cursor-pointer disabled:opacity-60"
          >
            {busy ? "Generating..." : "Generate Upcoming Weekly Slots"}
          </button>
        </form>
      </div>

      {/* Upcoming Slot Inventory */}
      <div className="bg-white border border-[#0A2EB8]/15 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-bold text-[#0B1230]">
              Upcoming Time Slots ({counts.total})
            </h3>
            <p className="text-xs text-[#475569] mt-0.5 tabular-nums">
              {counts.available} Available · {counts.reserved} Held/Booked · {counts.blocked} Blocked
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(["ALL", "AVAILABLE", "HELD", "BOOKED", "BLOCKED"] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer ${
                  statusFilter === st
                    ? "bg-[#011C92] text-white border-[#011C92]"
                    : "bg-[#F3F7FF] text-[#0B1230] border-[#0A2EB8]/15"
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        {filteredSlots.length === 0 ? (
          <div className="p-8 rounded-xl bg-[#F3F7FF] text-center space-y-1.5">
            <Clock className="w-7 h-7 text-[#0A2EB8]/45 mx-auto" />
            <p className="text-sm font-bold text-[#0B1230]">No matching upcoming slots</p>
            <p className="text-xs text-[#475569]">
              Add a date slot or generate your recurring weekly schedule above so Seekers can book verified windows.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {filteredSlots.map((slot) => {
              const isLocked = slot.status === "HELD" || slot.status === "BOOKED";
              const statusStyle =
                slot.status === "AVAILABLE"
                  ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                  : slot.status === "BLOCKED"
                  ? "bg-slate-100 text-slate-700 border-slate-200"
                  : slot.status === "HELD"
                  ? "bg-amber-50 text-amber-900 border-amber-300"
                  : "bg-[#0A2EB8] text-white border-[#0A2EB8]";

              return (
                <div
                  key={slot.slotId}
                  className="p-4 rounded-xl bg-[#F3F7FF] border border-[#0A2EB8]/15 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-extrabold text-[#0B1230] tabular-nums">
                        {slot.date} · {slot.dayOfWeek || ""}
                      </p>
                      <p className="text-sm font-bold text-[#0A2EB8] mt-0.5 tabular-nums">
                        {slot.startTime} – {slot.endTime} IST
                      </p>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-md border text-[10px] font-extrabold uppercase ${statusStyle}`}
                    >
                      {slot.status}
                    </span>
                  </div>

                  {isLocked ? (
                    <div className="text-[11px] font-semibold text-[#475569] flex items-center gap-1.5 pt-2 border-t border-[#0A2EB8]/10">
                      <Lock className="w-3.5 h-3.5 text-[#0A2EB8]" />
                      <span>
                        Locked by {slot.bookingId || slot.heldByRequestId || "active booking"}
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#0A2EB8]/10">
                      <button
                        type="button"
                        onClick={() => handleToggleBlock(slot)}
                        className="px-3 py-1.5 rounded-lg bg-white border border-[#0A2EB8]/20 text-xs font-bold text-[#0B1230] hover:bg-[#0A2EB8] hover:text-white cursor-pointer transition-colors"
                      >
                        {slot.status === "AVAILABLE" ? "Block Slot" : "Make Available"}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteSlot(slot)}
                        className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                        aria-label="Delete slot"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] font-medium text-amber-950 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0" />
          <span>
            Double-booking protection: Once a slot becomes HELD or BOOKED by a verified Seeker request, partners cannot block or delete it until completed or released.
          </span>
        </div>
      </div>
    </div>
  );
}
