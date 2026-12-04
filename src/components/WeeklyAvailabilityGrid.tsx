import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Lock,
  RotateCcw,
  Save,
  Sparkles,
} from "lucide-react";
import {
  PartnerAvailabilitySlotRecord,
  WeeklyGridCellInput,
  doSlotsOverlap,
  saveWeeklyAvailabilityGridChanges,
} from "../lib/partners";
import { normalizeDocId } from "../lib/firebase";
import { audio } from "../utils/audio";

export interface GridWindowDef {
  startTime: string;
  endTime: string;
  shortLabel: string;
  period: "Morning" | "Midday" | "Evening";
}

const GRID_WINDOWS: GridWindowDef[] = [
  { startTime: "06:00", endTime: "07:00", shortLabel: "6–7 AM", period: "Morning" },
  { startTime: "07:00", endTime: "08:00", shortLabel: "7–8 AM", period: "Morning" },
  { startTime: "08:00", endTime: "09:00", shortLabel: "8–9 AM", period: "Morning" },
  { startTime: "09:00", endTime: "10:00", shortLabel: "9–10 AM", period: "Morning" },
  { startTime: "11:00", endTime: "12:00", shortLabel: "11–12 PM", period: "Midday" },
  { startTime: "16:00", endTime: "17:00", shortLabel: "4–5 PM", period: "Evening" },
  { startTime: "17:00", endTime: "18:00", shortLabel: "5–6 PM", period: "Evening" },
  { startTime: "18:00", endTime: "19:00", shortLabel: "6–7 PM", period: "Evening" },
  { startTime: "19:00", endTime: "20:00", shortLabel: "7–8 PM", period: "Evening" },
  { startTime: "20:00", endTime: "21:00", shortLabel: "8–9 PM", period: "Evening" },
];

const WEEK_DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const WEEK_DAY_FULL = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
const MONTH_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

function toIsoDate(dt: Date): string {
  const yyyy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const dd = String(dt.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

interface DayColumn {
  dateIso: string;
  dayShort: string;
  dayFull: string;
  dateLabel: string;
  dayOfWeekIdx: number; // 0=Sun..6=Sat
  isToday: boolean;
  isPast: boolean;
  isWeekend: boolean;
}

function buildWeekDays(weekOffset: number, todayIso: string): DayColumn[] {
  const now = new Date();
  const mondayShift = (now.getDay() + 6) % 7; // 0 if Mon, 6 if Sun
  const monday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - mondayShift + weekOffset * 7
  );

  const cols: DayColumn[] = [];
  for (let i = 0; i < 7; i += 1) {
    const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
    const dateIso = toIsoDate(d);
    const dayIdx = d.getDay();
    cols.push({
      dateIso,
      dayShort: WEEK_DAY_SHORT[dayIdx],
      dayFull: WEEK_DAY_FULL[dayIdx],
      dateLabel: `${d.getDate()} ${MONTH_SHORT[d.getMonth()]}`,
      dayOfWeekIdx: dayIdx,
      isToday: dateIso === todayIso,
      isPast: dateIso < todayIso,
      isWeekend: dayIdx === 0 || dayIdx === 6,
    });
  }
  return cols;
}

function makeCellKey(date: string, startTime: string, endTime: string): string {
  return `${date}|${startTime}|${endTime}`;
}

type CellIntent = "open" | "close";

interface WeeklyAvailabilityGridProps {
  partnerId?: string;
  partnerUid: string;
  slots: PartnerAvailabilitySlotRecord[];
  title?: string;
  subtitle?: string;
  onManageAdvanced?: () => void;
}

export default function WeeklyAvailabilityGrid({
  partnerId,
  partnerUid,
  slots,
  title = "Weekly Hangout Availability Calendar",
  subtitle = "Click any time cell to toggle when Seekers can book you. Held or booked slots stay locked automatically.",
  onManageAdvanced,
}: WeeklyAvailabilityGridProps) {
  const todayIso = useMemo(() => toIsoDate(new Date()), []);
  const [weekOffset, setWeekOffset] = useState(0);
  const [autoSave, setAutoSave] = useState(true);
  const [draftChanges, setDraftChanges] = useState<Record<string, CellIntent>>({});
  const [saving, setSaving] = useState(false);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const weekDays = useMemo(
    () => buildWeekDays(weekOffset, todayIso),
    [weekOffset, todayIso]
  );

  const effectivePartnerId = useMemo(
    () =>
      partnerId ? normalizeDocId(partnerId) : normalizeDocId(`partner_${partnerUid}`),
    [partnerId, partnerUid]
  );

  const slotsByDate = useMemo(() => {
    const map = new Map<string, PartnerAvailabilitySlotRecord[]>();
    for (const s of slots) {
      const list = map.get(s.date) || [];
      list.push(s);
      map.set(s.date, list);
    }
    return map;
  }, [slots]);

  const getCellMeta = useCallback(
    (dateIso: string, win: GridWindowDef) => {
      const daySlots = slotsByDate.get(dateIso) || [];
      const exactSlot = daySlots.find(
        (s) => s.startTime === win.startTime && s.endTime === win.endTime
      );
      const overlapSlot =
        exactSlot ||
        daySlots.find((s) =>
          doSlotsOverlap(s.startTime, s.endTime, win.startTime, win.endTime)
        );

      const cellKey = makeCellKey(dateIso, win.startTime, win.endTime);
      const pending = draftChanges[cellKey];

      const isLocked =
        overlapSlot?.status === "HELD" || overlapSlot?.status === "BOOKED";
      const isCustomOverlap =
        Boolean(overlapSlot && !exactSlot) && !isLocked;

      let effectiveOpen = false;
      if (isLocked) {
        effectiveOpen = false;
      } else if (pending === "open") {
        effectiveOpen = true;
      } else if (pending === "close") {
        effectiveOpen = false;
      } else if (exactSlot) {
        effectiveOpen = exactSlot.status === "AVAILABLE";
      } else if (overlapSlot) {
        effectiveOpen = overlapSlot.status === "AVAILABLE";
      }

      return {
        cellKey,
        exactSlot,
        overlapSlot,
        pending,
        isLocked,
        isCustomOverlap,
        effectiveOpen,
      };
    },
    [slotsByDate, draftChanges]
  );

  const pendingCount = useMemo(
    () => Object.keys(draftChanges).length,
    [draftChanges]
  );

  const weekSummary = useMemo(() => {
    let openCount = 0;
    let lockedCount = 0;
    for (const day of weekDays) {
      if (day.isPast) continue;
      for (const win of GRID_WINDOWS) {
        const meta = getCellMeta(day.dateIso, win);
        if (meta.isLocked) lockedCount += 1;
        else if (meta.effectiveOpen) openCount += 1;
      }
    }
    return { openCount, lockedCount };
  }, [weekDays, getCellMeta]);

  const flushChanges = useCallback(
    async (overrideMap?: Record<string, CellIntent>) => {
      const targetMap = overrideMap ?? draftChanges;
      const entries = Object.entries(targetMap);
      if (entries.length === 0 || !partnerUid) return;

      const openCells: WeeklyGridCellInput[] = [];
      const closeSlotIds: string[] = [];

      for (const [cellKey, intent] of entries) {
        const [date, startTime, endTime] = cellKey.split("|");
        if (!date || !startTime || !endTime) continue;

        const daySlots = slotsByDate.get(date) || [];
        const exactSlot = daySlots.find(
          (s) => s.startTime === startTime && s.endTime === endTime
        );

        if (intent === "open") {
          openCells.push({ date, startTime, endTime });
        } else if (exactSlot && (exactSlot.status === "AVAILABLE" || exactSlot.status === "BLOCKED")) {
          closeSlotIds.push(exactSlot.slotId);
        }
      }

      if (openCells.length === 0 && closeSlotIds.length === 0) {
        setDraftChanges({});
        return;
      }

      setSaving(true);
      setErrorBanner(null);
      try {
        const res = await saveWeeklyAvailabilityGridChanges({
          partnerId: effectivePartnerId,
          partnerUid,
          openCells,
          closeSlotIds,
          existingSlots: slots,
        });

        setDraftChanges((prev) => {
          const next = { ...prev };
          for (const [k, committedIntent] of entries) {
            if (next[k] === committedIntent) {
              delete next[k];
            }
          }
          return next;
        });

        const totalApplied = res.addedCount + res.reopenedCount + res.removedCount;
        if (totalApplied > 0) {
          audio.playSuccess();
          const parts: string[] = [];
          if (res.addedCount + res.reopenedCount > 0) {
            parts.push(`${res.addedCount + res.reopenedCount} opened`);
          }
          if (res.removedCount > 0) {
            parts.push(`${res.removedCount} closed`);
          }
          setStatusBanner(
            `Saved to live calendar (${parts.join(" · ")})${
              res.skippedConflicts > 0
                ? ` · ${res.skippedConflicts} skipped due to existing slot`
                : ""
            }.`
          );
        } else if (res.skippedConflicts > 0) {
          setErrorBanner(
            `${res.skippedConflicts} slot(s) overlapped with an existing custom or booked window.`
          );
        }
      } catch (err: any) {
        setErrorBanner(
          err?.message ||
            "Could not save availability slots. Ensure your email is verified and try again."
        );
      } finally {
        setSaving(false);
      }
    },
    [draftChanges, partnerUid, slotsByDate, effectivePartnerId, slots]
  );

  // Debounced auto-save so rapid multi-cell clicks batch into 1 atomic Firestore writeBatch
  const autoSaveTimerRef = useRef<number | null>(null);
  useEffect(() => {
    if (!autoSave || pendingCount === 0 || saving) return;
    if (autoSaveTimerRef.current) {
      window.clearTimeout(autoSaveTimerRef.current);
    }
    autoSaveTimerRef.current = window.setTimeout(() => {
      void flushChanges();
    }, 500);
    return () => {
      if (autoSaveTimerRef.current) {
        window.clearTimeout(autoSaveTimerRef.current);
      }
    };
  }, [autoSave, pendingCount, saving, flushChanges]);

  const toggleSingleCell = (day: DayColumn, win: GridWindowDef) => {
    if (day.isPast) return;
    setErrorBanner(null);
    setStatusBanner(null);

    const meta = getCellMeta(day.dateIso, win);
    if (meta.isLocked) {
      setErrorBanner(
        `${day.dayShort} ${win.shortLabel} is locked by an active Seeker booking or hold.`
      );
      return;
    }
    if (meta.isCustomOverlap && meta.overlapSlot) {
      setErrorBanner(
        `${day.dayShort} ${win.shortLabel} is covered by custom slot ${meta.overlapSlot.startTime}–${meta.overlapSlot.endTime}. Manage custom ranges in Availability Calendar.`
      );
      return;
    }

    audio.playClick();
    const savedIsOpen = meta.exactSlot?.status === "AVAILABLE";
    const nextOpen = !meta.effectiveOpen;

    setDraftChanges((prev) => {
      const next = { ...prev };
      if (nextOpen === savedIsOpen) {
        delete next[meta.cellKey];
      } else {
        next[meta.cellKey] = nextOpen ? "open" : "close";
      }
      return next;
    });
  };

  const toggleWholeDay = (day: DayColumn) => {
    if (day.isPast) return;
    setErrorBanner(null);
    setStatusBanner(null);
    audio.playClick();

    const editable = GRID_WINDOWS.filter((win) => {
      const m = getCellMeta(day.dateIso, win);
      return !m.isLocked && !m.isCustomOverlap;
    });
    if (editable.length === 0) return;

    const currentlyOpenCount = editable.filter(
      (win) => getCellMeta(day.dateIso, win).effectiveOpen
    ).length;
    const targetOpen = currentlyOpenCount < editable.length / 2;

    setDraftChanges((prev) => {
      const next = { ...prev };
      for (const win of editable) {
        const meta = getCellMeta(day.dateIso, win);
        const savedIsOpen = meta.exactSlot?.status === "AVAILABLE";
        if (targetOpen === savedIsOpen) {
          delete next[meta.cellKey];
        } else {
          next[meta.cellKey] = targetOpen ? "open" : "close";
        }
      }
      return next;
    });
  };

  const toggleWholeTimeRow = (win: GridWindowDef) => {
    setErrorBanner(null);
    setStatusBanner(null);
    audio.playClick();

    const editableDays = weekDays.filter((day) => {
      if (day.isPast) return false;
      const m = getCellMeta(day.dateIso, win);
      return !m.isLocked && !m.isCustomOverlap;
    });
    if (editableDays.length === 0) return;

    const currentlyOpenCount = editableDays.filter(
      (d) => getCellMeta(d.dateIso, win).effectiveOpen
    ).length;
    const targetOpen = currentlyOpenCount < editableDays.length;

    setDraftChanges((prev) => {
      const next = { ...prev };
      for (const day of editableDays) {
        const meta = getCellMeta(day.dateIso, win);
        const savedIsOpen = meta.exactSlot?.status === "AVAILABLE";
        if (targetOpen === savedIsOpen) {
          delete next[meta.cellKey];
        } else {
          next[meta.cellKey] = targetOpen ? "open" : "close";
        }
      }
      return next;
    });
  };

  const applyPreset = (preset: "morning" | "evening" | "weekends" | "clear") => {
    setErrorBanner(null);
    setStatusBanner(null);
    audio.playClick();

    setDraftChanges((prev) => {
      const next = { ...prev };
      for (const day of weekDays) {
        if (day.isPast) continue;
        for (const win of GRID_WINDOWS) {
          const meta = getCellMeta(day.dateIso, win);
          if (meta.isLocked || meta.isCustomOverlap) continue;
          const savedIsOpen = meta.exactSlot?.status === "AVAILABLE";

          let shouldOpen: boolean | null = null;
          if (preset === "clear") {
            shouldOpen = false;
          } else if (preset === "morning" && win.period === "Morning") {
            shouldOpen = true;
          } else if (preset === "evening" && win.period === "Evening") {
            shouldOpen = true;
          } else if (
            preset === "weekends" &&
            day.isWeekend &&
            (win.period === "Morning" || win.period === "Evening")
          ) {
            shouldOpen = true;
          }

          if (shouldOpen === null) continue;
          if (shouldOpen === savedIsOpen) {
            delete next[meta.cellKey];
          } else {
            next[meta.cellKey] = shouldOpen ? "open" : "close";
          }
        }
      }
      return next;
    });
  };

  const copyWeekPatternForward = async () => {
    setErrorBanner(null);
    setStatusBanner(null);
    audio.playClick();

    // Flush pending edits in visible week first if any
    if (pendingCount > 0) {
      await flushChanges();
    }

    const openPattern: { dayOfWeekIdx: number; win: GridWindowDef }[] = [];
    for (const day of weekDays) {
      for (const win of GRID_WINDOWS) {
        const meta = getCellMeta(day.dateIso, win);
        if (meta.effectiveOpen) {
          openPattern.push({ dayOfWeekIdx: day.dayOfWeekIdx, win });
        }
      }
    }

    if (openPattern.length === 0) {
      setErrorBanner("Open at least one slot in this week before copying forward.");
      return;
    }

    const openCells: WeeklyGridCellInput[] = [];
    for (let futureOffset = weekOffset + 1; futureOffset <= Math.min(3, weekOffset + 3); futureOffset += 1) {
      const futureDays = buildWeekDays(futureOffset, todayIso);
      for (const item of openPattern) {
        const targetDay = futureDays.find((d) => d.dayOfWeekIdx === item.dayOfWeekIdx);
        if (!targetDay || targetDay.isPast) continue;
        openCells.push({
          date: targetDay.dateIso,
          startTime: item.win.startTime,
          endTime: item.win.endTime,
          dayOfWeek: targetDay.dayFull,
        });
      }
    }

    if (openCells.length === 0) {
      setErrorBanner("No future weeks left in the 4-week window to copy into.");
      return;
    }

    setSaving(true);
    try {
      const res = await saveWeeklyAvailabilityGridChanges({
        partnerId: effectivePartnerId,
        partnerUid,
        openCells,
        closeSlotIds: [],
        existingSlots: slots,
      });
      audio.playSuccess();
      setStatusBanner(
        `Copied weekly schedule forward: ${res.addedCount + res.reopenedCount} new open slot(s) published for upcoming weeks.`
      );
    } catch (err: any) {
      setErrorBanner(err?.message || "Could not copy weekly schedule forward.");
    } finally {
      setSaving(false);
    }
  };

  const weekRangeLabel = `${weekDays[0].dateLabel} – ${weekDays[6].dateLabel}`;

  return (
    <section
      id="weekly-availability-grid"
      className="bg-white border border-[#0A2EB8]/15 rounded-3xl p-4 sm:p-6 space-y-4 shadow-[0_12px_32px_-24px_rgba(1,28,146,0.22)]"
    >
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-[#0B1230]/8 pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <CalendarDays className="w-5 h-5 text-[#0A2EB8] shrink-0" />
            <h3 className="font-display text-lg sm:text-xl font-extrabold text-[#0B1230]">
              {title}
            </h3>
            <span className="text-xs font-extrabold text-[#0A2EB8] tabular-nums">
              · {weekSummary.openCount} open this week
              {weekSummary.lockedCount > 0 ? ` · ${weekSummary.lockedCount} booked` : ""}
            </span>
          </div>
          <p className="text-xs text-[#475569] leading-relaxed">{subtitle}</p>
        </div>

        {/* Save & Auto-save Controls */}
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <label className="inline-flex items-center gap-2 text-xs font-bold text-[#0B1230] px-3 py-2 rounded-xl bg-[#F3F7FF] border border-[#0A2EB8]/15 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={autoSave}
              onChange={(e) => setAutoSave(e.target.checked)}
              className="w-4 h-4 accent-[#0A2EB8]"
            />
            <span>Auto-save taps</span>
          </label>

          <button
            type="button"
            disabled={saving || pendingCount === 0}
            onClick={() => void flushChanges()}
            className={`min-h-[42px] px-4 py-2 rounded-full font-extrabold text-xs inline-flex items-center gap-1.5 transition-all whitespace-nowrap ${
              pendingCount > 0
                ? "bg-[#FFC83D] hover:bg-[#f5bc2c] text-[#0B1230] shadow-sm cursor-pointer"
                : "bg-[#19C37D]/15 text-[#0B1230] border border-[#19C37D]/40 cursor-default"
            } disabled:opacity-70`}
          >
            <Save className="w-3.5 h-3.5" />
            <span>
              {saving
                ? "Saving Schedule..."
                : pendingCount > 0
                ? `Save Availability (${pendingCount})`
                : "Schedule Synced ✓"}
            </span>
          </button>

          {onManageAdvanced && (
            <button
              type="button"
              onClick={() => {
                audio.playClick();
                onManageAdvanced();
              }}
              className="min-h-[40px] px-3.5 py-2 rounded-full bg-white border border-[#0A2EB8]/20 hover:bg-[#F3F7FF] text-[#0A2EB8] text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              Custom Times →
            </button>
          )}
        </div>
      </div>

      {/* Feedback Banners */}
      {errorBanner && (
        <div className="p-3 rounded-2xl bg-amber-50 border border-amber-300 text-xs font-semibold text-amber-950 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <span>{errorBanner}</span>
        </div>
      )}

      {statusBanner && (
        <div className="p-3 rounded-2xl bg-[#19C37D]/15 border border-[#19C37D] text-xs font-semibold text-[#0B1230] flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#19C37D] shrink-0 mt-0.5" />
          <span>{statusBanner}</span>
        </div>
      )}

      {/* Week Switcher + Quick Fill Presets */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        {/* Week Navigator */}
        <div className="inline-flex items-center gap-1.5 bg-[#F3F7FF] border border-[#0A2EB8]/15 rounded-full p-1 self-start">
          <button
            type="button"
            disabled={weekOffset === 0}
            onClick={() => {
              audio.playClick();
              setWeekOffset((w) => Math.max(0, w - 1));
            }}
            aria-label="Previous week"
            className="w-8 h-8 rounded-full flex items-center justify-center text-[#0B1230] hover:bg-white disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="px-2.5 text-xs font-extrabold text-[#0B1230] tabular-nums whitespace-nowrap">
            {weekOffset === 0
              ? `This Week · ${weekRangeLabel}`
              : weekOffset === 1
              ? `Next Week · ${weekRangeLabel}`
              : `Week +${weekOffset} · ${weekRangeLabel}`}
          </span>
          <button
            type="button"
            disabled={weekOffset >= 3}
            onClick={() => {
              audio.playClick();
              setWeekOffset((w) => Math.min(3, w + 1));
            }}
            aria-label="Next week"
            className="w-8 h-8 rounded-full flex items-center justify-center text-[#0B1230] hover:bg-white disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* One-Click Presets */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => applyPreset("morning")}
            className="min-h-[34px] px-3 py-1 rounded-xl bg-[#F3F7FF] hover:bg-blue-100/80 border border-[#0A2EB8]/15 text-[#011C92] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <Sparkles className="w-3 h-3 text-[#0A2EB8]" />
            <span>Mornings (6–10 AM)</span>
          </button>
          <button
            type="button"
            onClick={() => applyPreset("evening")}
            className="min-h-[34px] px-3 py-1 rounded-xl bg-[#F3F7FF] hover:bg-blue-100/80 border border-[#0A2EB8]/15 text-[#011C92] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <Sparkles className="w-3 h-3 text-[#0A2EB8]" />
            <span>Evenings (4–9 PM)</span>
          </button>
          <button
            type="button"
            onClick={() => applyPreset("weekends")}
            className="min-h-[34px] px-3 py-1 rounded-xl bg-[#F3F7FF] hover:bg-blue-100/80 border border-[#0A2EB8]/15 text-[#011C92] text-[11px] font-bold cursor-pointer"
          >
            <span>Weekends Open</span>
          </button>
          {weekOffset < 3 && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void copyWeekPatternForward()}
              className="min-h-[34px] px-3 py-1 rounded-xl bg-white hover:bg-[#F3F7FF] border border-[#0A2EB8]/25 text-[#0A2EB8] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
            >
              <Copy className="w-3 h-3" />
              <span>Copy to Next Weeks</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => applyPreset("clear")}
            className="min-h-[34px] px-3 py-1 rounded-xl bg-white hover:bg-rose-50 border border-slate-200 text-[#475569] hover:text-rose-700 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Clear Week</span>
          </button>
        </div>
      </div>

      {/* Interactive 7-Day Visual Time Grid (Sticky Time Column for Smooth Mobile Scroll) */}
      <div className="overflow-x-auto rounded-2xl border border-[#0A2EB8]/15 bg-[#F9FBFF]">
        <table className="w-full min-w-[660px] border-collapse table-fixed">
          <thead>
            <tr className="bg-white border-b border-[#0A2EB8]/15">
              <th className="sticky left-0 z-20 bg-white w-[108px] px-3 py-3 text-left border-r border-[#0A2EB8]/12">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#475569] inline-flex items-center gap-1">
                  <Clock className="w-3 h-3 text-[#0A2EB8]" />
                  <span>IST Window</span>
                </span>
              </th>
              {weekDays.map((day) => (
                <th key={day.dateIso} className="p-1.5 text-center align-middle">
                  <button
                    type="button"
                    disabled={day.isPast}
                    onClick={() => toggleWholeDay(day)}
                    title={day.isPast ? "Past date" : `Toggle all slots on ${day.dayFull}`}
                    className={`w-full py-2 px-1 rounded-xl transition-colors ${
                      day.isPast
                        ? "opacity-45 cursor-not-allowed text-slate-400"
                        : day.isToday
                        ? "bg-[#0A2EB8] text-white hover:bg-[#011C92] cursor-pointer"
                        : day.isWeekend
                        ? "bg-[#F3F7FF] hover:bg-blue-100/80 text-[#011C92] cursor-pointer"
                        : "hover:bg-[#F3F7FF] text-[#0B1230] cursor-pointer"
                    }`}
                  >
                    <span className="block text-[11px] font-extrabold uppercase tracking-wide">
                      {day.dayShort} {day.isToday ? "· Today" : ""}
                    </span>
                    <span
                      className={`block text-[11px] font-semibold tabular-nums ${
                        day.isToday ? "text-white/85" : "text-[#64748B]"
                      }`}
                    >
                      {day.dateLabel}
                    </span>
                  </button>
                </th>
              ))}
            </tr>
          </thead>

          <tbody className="divide-y divide-[#0A2EB8]/10">
            {GRID_WINDOWS.map((win) => (
              <tr key={win.startTime} className="hover:bg-white/70 transition-colors">
                <td className="sticky left-0 z-10 bg-white border-r border-[#0A2EB8]/12 px-2 py-1.5">
                  <button
                    type="button"
                    onClick={() => toggleWholeTimeRow(win)}
                    title={`Toggle ${win.shortLabel} across this week`}
                    className="w-full text-left px-1.5 py-1.5 rounded-lg hover:bg-[#F3F7FF] cursor-pointer transition-colors"
                  >
                    <span className="block text-xs font-extrabold text-[#0B1230] tabular-nums whitespace-nowrap">
                      {win.shortLabel}
                    </span>
                    <span className="block text-[10px] font-semibold text-[#64748B]">
                      {win.period}
                    </span>
                  </button>
                </td>

                {weekDays.map((day) => {
                  const meta = getCellMeta(day.dateIso, win);

                  if (day.isPast) {
                    return (
                      <td key={day.dateIso} className="p-1.5">
                        <div className="min-h-[44px] rounded-xl bg-slate-100/80 border border-slate-200/70 flex items-center justify-center text-[10px] font-semibold text-slate-400 select-none">
                          Past
                        </div>
                      </td>
                    );
                  }

                  if (meta.isLocked) {
                    return (
                      <td key={day.dateIso} className="p-1.5">
                        <div
                          title={`Locked (${meta.overlapSlot?.status}) — cannot be edited`}
                          className="min-h-[44px] px-1 rounded-xl bg-[#011C92] text-white flex items-center justify-center gap-1 text-[11px] font-extrabold select-none shadow-2xs"
                        >
                          <Lock className="w-3 h-3 text-[#FFC83D] shrink-0" />
                          <span>
                            {meta.overlapSlot?.status === "BOOKED" ? "Booked" : "Held"}
                          </span>
                        </div>
                      </td>
                    );
                  }

                  const isPending = Boolean(meta.pending);

                  return (
                    <td key={day.dateIso} className="p-1.5">
                      <button
                        type="button"
                        onClick={() => toggleSingleCell(day, win)}
                        aria-pressed={meta.effectiveOpen}
                        aria-label={`${day.dayFull} ${day.dateLabel} ${win.shortLabel}: ${
                          meta.effectiveOpen ? "Open for hangouts" : "Closed"
                        }`}
                        className={`w-full min-h-[44px] px-1.5 rounded-xl border text-[11px] font-extrabold flex items-center justify-center gap-1 transition-all cursor-pointer select-none ${
                          meta.effectiveOpen
                            ? isPending
                              ? "bg-[#0A2EB8] text-white border-[#0A2EB8] ring-2 ring-[#3DAAFC]/50 shadow-xs"
                              : "bg-[#19C37D] hover:bg-[#15b070] text-[#0B1230] border-[#15b070] shadow-2xs"
                            : isPending
                            ? "bg-rose-50 text-rose-700 border-rose-300 border-dashed"
                            : meta.exactSlot?.status === "BLOCKED"
                            ? "bg-slate-100 hover:bg-[#F3F7FF] text-slate-600 border-slate-300"
                            : "bg-white hover:bg-[#F3F7FF] text-[#64748B] hover:text-[#0A2EB8] border-[#0A2EB8]/15"
                        }`}
                      >
                        {meta.effectiveOpen ? (
                          <>
                            <Check className="w-3.5 h-3.5 shrink-0" />
                            <span>{meta.isCustomOverlap ? "Custom" : "Open"}</span>
                          </>
                        ) : isPending ? (
                          <span>Closing</span>
                        ) : meta.exactSlot?.status === "BLOCKED" ? (
                          <span>Blocked</span>
                        ) : (
                          <span className="font-semibold">+ Open</span>
                        )}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Legend & Interaction Tip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-[#475569]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5 font-semibold text-[#0B1230]">
            <span className="w-3.5 h-3.5 rounded bg-[#19C37D] inline-block border border-[#15b070]" />
            Open for Seekers
          </span>
          <span className="inline-flex items-center gap-1.5 font-semibold text-[#0B1230]">
            <span className="w-3.5 h-3.5 rounded bg-[#0A2EB8] inline-block" />
            Pending Save
          </span>
          <span className="inline-flex items-center gap-1.5 font-semibold text-[#0B1230]">
            <span className="w-3.5 h-3.5 rounded bg-[#011C92] inline-block" />
            Held / Booked (Locked)
          </span>
          <span className="inline-flex items-center gap-1.5 font-semibold text-[#0B1230]">
            <span className="w-3.5 h-3.5 rounded bg-white border border-[#0A2EB8]/20 inline-block" />
            Not Open
          </span>
        </div>

        <span className="font-medium text-[#64748B]">
          Tip: Tap a day header or time row label to toggle multiple windows at once.
        </span>
      </div>
    </section>
  );
}
