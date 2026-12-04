import React, { useEffect, useMemo, useState } from "react";
import {
  Activity,
  Award,
  Bell,
  Calendar,
  Download,
  Flag,
  IndianRupee,
  Lock,
  MapPin,
  MessageCircle,
  Radio,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { UserProfile } from "../contexts/AuthContext";
import { BookingRecord, PartnerRecord } from "../lib/bookings";
import {
  PartnerAvailabilitySlotRecord,
  PartnerProfileRecord,
} from "../lib/partners";
import {
  BookingRequestRecord,
  HangoutFeedbackRecord,
  ReviewRecord,
} from "../lib/marketplace";
import { PaymentRecord } from "../lib/payments";
import { ContentReportRecord } from "../lib/reports";
import { AdminLogRecord } from "../lib/adminLogs";
import { NotificationRecord } from "../lib/notifications";
import {
  GuardianDispatchRecord,
  HangoutAuditEventRecord,
  HangoutSessionRecord,
  SafetyAlertRecord,
  subscribeHangoutAuditEvents,
} from "../lib/hangoutSessions";
import {
  HangoutChatMessageRecord,
  HangoutChatThreadRecord,
  subscribeHangoutChatMessages,
} from "../lib/chat";
import { BlueLightOrbs } from "./BlueLightRatingScale";
import { audio } from "../utils/audio";

type TraceScope =
  | "all"
  | "booking"
  | "request"
  | "payment"
  | "member"
  | "partner"
  | "session"
  | "guardian"
  | "chat"
  | "feedback"
  | "slot"
  | "alert_report"
  | "notif_log";

interface TraceEntity {
  uidKey: string;
  scope: Exclude<TraceScope, "all">;
  kindLabel: string;
  id: string;
  title: string;
  subtitle: string;
  status: string;
  timestampMs: number;
  searchBlob: string;
  relatedBookingId?: string;
  relatedRequestId?: string;
  relatedUids: string[];
  relatedPartnerId?: string;
  relatedThreadId?: string;
}

interface AdminTraceExplorerProps {
  bookings: BookingRecord[];
  bookingRequests: BookingRequestRecord[];
  payments: PaymentRecord[];
  users: UserProfile[];
  canonicalPartners: PartnerProfileRecord[];
  legacyPartners: PartnerRecord[];
  hangoutSessions: HangoutSessionRecord[];
  safetyAlerts: SafetyAlertRecord[];
  guardianDispatches: GuardianDispatchRecord[];
  chatThreads: HangoutChatThreadRecord[];
  feedbacks: HangoutFeedbackRecord[];
  reviews: ReviewRecord[];
  availabilitySlots: PartnerAvailabilitySlotRecord[];
  reports: ContentReportRecord[];
  notifications: NotificationRecord[];
  adminLogs: AdminLogRecord[];
  kycDocCounts: Record<string, number>;
}

const SCOPE_LABELS: { id: TraceScope; label: string }[] = [
  { id: "all", label: "Everything" },
  { id: "booking", label: "Bookings" },
  { id: "request", label: "Requests" },
  { id: "payment", label: "Payments" },
  { id: "member", label: "Members" },
  { id: "partner", label: "Partners" },
  { id: "session", label: "Blue Light" },
  { id: "guardian", label: "Guardians SOS" },
  { id: "chat", label: "Live Chats" },
  { id: "feedback", label: "Feedback & Reviews" },
  { id: "slot", label: "Time Slots" },
  { id: "alert_report", label: "Alerts & Reports" },
  { id: "notif_log", label: "Notifs & Logs" },
];

function tsMs(ts?: { toMillis?: () => number } | number | null): number {
  if (!ts) return 0;
  if (typeof ts === "number") return ts;
  return ts.toMillis?.() || 0;
}

function fmtDateTime(ms?: number): string {
  if (!ms) return "—";
  return new Date(ms).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function AdminTraceExplorer({
  bookings,
  bookingRequests,
  payments,
  users,
  canonicalPartners,
  legacyPartners,
  hangoutSessions,
  safetyAlerts,
  guardianDispatches,
  chatThreads,
  feedbacks,
  reviews,
  availabilitySlots,
  reports,
  notifications,
  adminLogs,
  kycDocCounts,
}: AdminTraceExplorerProps) {
  const [traceQuery, setTraceQuery] = useState("");
  const [scope, setScope] = useState<TraceScope>("all");
  const [selectedEntity, setSelectedEntity] = useState<TraceEntity | null>(null);
  const [inspectedMessages, setInspectedMessages] = useState<HangoutChatMessageRecord[]>([]);
  const [inspectedAuditEvents, setInspectedAuditEvents] = useState<HangoutAuditEventRecord[]>([]);

  const unifiedEntities = useMemo<TraceEntity[]>(() => {
    const out: TraceEntity[] = [];

    for (const b of bookings) {
      out.push({
        uidKey: `booking:${b.bookingId}`,
        scope: "booking",
        kindLabel: "Confirmed / Live Booking",
        id: b.bookingId,
        title: `${b.experienceTitle} (${b.seekerName} ↔ ${b.partnerName})`,
        subtitle: `${b.dayLabel} · ${b.startHour} · ${b.venue} · ₹${b.chargedPriceInr}`,
        status: b.status.toUpperCase(),
        timestampMs: tsMs(b.updatedAt) || tsMs(b.createdAt),
        searchBlob: [
          b.bookingId,
          b.requestId,
          b.seekerUid,
          b.seekerName,
          b.seekerEmail,
          b.seekerPhone,
          b.partnerUid,
          b.partnerId,
          b.partnerName,
          b.experienceTitle,
          b.venue,
          b.status,
          b.paymentId,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase(),
        relatedBookingId: b.bookingId,
        relatedRequestId: b.requestId,
        relatedUids: [b.seekerUid, b.partnerUid].filter(Boolean),
        relatedPartnerId: b.partnerId,
        relatedThreadId: b.requestId || b.bookingId,
      });
    }

    for (const r of bookingRequests) {
      out.push({
        uidKey: `request:${r.requestId}`,
        scope: "request",
        kindLabel: "Booking Request",
        id: r.requestId,
        title: `${r.activityTitle} · ${r.location}`,
        subtitle: `${r.requestedDate} ${r.requestedStartTime} · ${r.durationMinutes}m · ₹${
          r.proposedAltPriceInr ?? r.proposedPriceInr
        }`,
        status: r.status,
        timestampMs: tsMs(r.updatedAt) || tsMs(r.createdAt),
        searchBlob: [
          r.requestId,
          r.bookingId,
          r.slotId,
          r.seekerUid,
          r.partnerUid,
          r.partnerId,
          r.activityTitle,
          r.location,
          r.seekerNote,
          r.partnerNote,
          r.status,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase(),
        relatedBookingId: r.bookingId,
        relatedRequestId: r.requestId,
        relatedUids: [r.seekerUid, r.partnerUid].filter(Boolean),
        relatedPartnerId: r.partnerId,
        relatedThreadId: r.requestId,
      });
    }

    for (const p of payments) {
      out.push({
        uidKey: `payment:${p.paymentId}`,
        scope: "payment",
        kindLabel: "Payment & Payout Ledger",
        id: p.paymentId,
        title: `₹${p.amountInr} (${p.status}) → Partner Net ₹${p.partnerPayoutInr}`,
        subtitle: `Booking #${p.bookingId} · Gateway ${p.gatewayPaymentId || p.gatewayOrderId} · Payout ${p.payoutStatus}`,
        status: `${p.status} · ${p.payoutStatus}`,
        timestampMs: tsMs(p.updatedAt) || tsMs(p.createdAt),
        searchBlob: [
          p.paymentId,
          p.bookingId,
          p.requestId,
          p.seekerUid,
          p.partnerUid,
          p.gatewayOrderId,
          p.gatewayPaymentId,
          p.status,
          p.payoutStatus,
          p.refundReason,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase(),
        relatedBookingId: p.bookingId,
        relatedRequestId: p.requestId,
        relatedUids: [p.seekerUid, p.partnerUid].filter(Boolean),
        relatedThreadId: p.requestId || p.bookingId,
      });
    }

    for (const u of users) {
      out.push({
        uidKey: `member:${u.uid}`,
        scope: "member",
        kindLabel: `Member (${u.role})`,
        id: u.uid,
        title: `${u.name} (${u.email})`,
        subtitle: `${u.phone || "No phone"} · ${u.city} (${u.preferredHub || "NCR"}) · ${
          u.kycVerified ? "KYC Verified" : u.govtIdLast4 ? "KYC Pending" : "KYC Incomplete"
        } · ${u.bluePoints || 0} Blue Points`,
        status: u.kycVerified ? "KYC VERIFIED" : u.role.toUpperCase(),
        timestampMs: tsMs(u.updatedAt) || tsMs(u.createdAt),
        searchBlob: [
          u.uid,
          u.name,
          u.email,
          u.phone,
          u.city,
          u.preferredHub,
          u.role,
          u.govtIdLast4,
          u.emergencyContact,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase(),
        relatedUids: [u.uid],
      });
    }

    for (const cp of canonicalPartners) {
      out.push({
        uidKey: `partner:${cp.partnerId}`,
        scope: "partner",
        kindLabel: "Hangout Partner Profile",
        id: cp.partnerId,
        title: `${cp.displayName} · ${cp.city}`,
        subtitle: `${cp.hubs.join(", ")} · ₹${cp.pricing1hInr}/hr · ★${cp.ratingAvg.toFixed(
          1
        )} · Docs: ${kycDocCounts[cp.partnerId] || 0}`,
        status: `${cp.verificationStatus.toUpperCase()}${cp.isActive ? " · LIVE" : ""}`,
        timestampMs: tsMs(cp.updatedAt) || tsMs(cp.createdAt),
        searchBlob: [
          cp.partnerId,
          cp.uid,
          cp.displayName,
          cp.city,
          ...cp.hubs,
          ...cp.activities,
          ...cp.skills,
          cp.verificationStatus,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase(),
        relatedUids: [cp.uid],
        relatedPartnerId: cp.partnerId,
      });
    }

    for (const s of hangoutSessions) {
      out.push({
        uidKey: `session:${s.bookingId}`,
        scope: "session",
        kindLabel: "Blue Light Session",
        id: s.bookingId,
        title: `${s.activityTitle} (${s.seekerName} ↔ ${s.partnerName})`,
        subtitle: `${s.venue} · Seeker Verified: ${s.seekerVerified ? "✓" : "No"} · Partner Verified: ${
          s.partnerVerified ? "✓" : "No"
        } · SOS: ${s.sosStatus}`,
        status: s.status,
        timestampMs:
          s.endedAtMs || s.startedAtMs || tsMs(s.updatedAt) || tsMs(s.createdAt),
        searchBlob: [
          s.bookingId,
          s.seekerUid,
          s.partnerUid,
          s.partnerId,
          s.seekerName,
          s.partnerName,
          s.activityTitle,
          s.venue,
          s.status,
          s.sosStatus,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase(),
        relatedBookingId: s.bookingId,
        relatedUids: [s.seekerUid, s.partnerUid].filter(Boolean),
        relatedPartnerId: s.partnerId,
        relatedThreadId: s.bookingId,
      });
    }

    for (const g of guardianDispatches) {
      out.push({
        uidKey: `guardian:${g.dispatchId}`,
        scope: "guardian",
        kindLabel: "Blue Light Guardian SOS Dispatch",
        id: g.dispatchId,
        title: `SOS by ${g.reporterName} → Guardian ${g.guardianName}`,
        subtitle: `${g.venue} (${g.city || "NCR"}) · Phone: ${
          g.reporterPhone || "—"
        } · ${g.lat ? `${g.lat.toFixed(4)}, ${g.lng?.toFixed(4)}` : "Venue pinned"}`,
        status: g.status,
        timestampMs: tsMs(g.updatedAt) || tsMs(g.createdAt),
        searchBlob: [
          g.dispatchId,
          g.bookingId,
          g.reporterUid,
          g.reporterName,
          g.reporterPhone,
          g.guardianUid,
          g.guardianName,
          g.venue,
          g.city,
          g.status,
          g.details,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase(),
        relatedBookingId: g.bookingId,
        relatedUids: [g.reporterUid, g.guardianUid].filter(Boolean),
      });
    }

    for (const c of chatThreads) {
      out.push({
        uidKey: `chat:${c.threadId}`,
        scope: "chat",
        kindLabel: "1-on-1 Hangout Chat",
        id: c.threadId,
        title: `${c.seekerName} ↔ ${c.partnerName} · ${c.activityTitle}`,
        subtitle: c.lastMessage
          ? `${c.lastSenderName ? `${c.lastSenderName}: ` : ""}${c.lastMessage}`
          : "Chat thread initialized",
        status: "CHAT THREAD",
        timestampMs: c.lastMessageAtMs || tsMs(c.updatedAt) || tsMs(c.createdAt),
        searchBlob: [
          c.threadId,
          c.seekerUid,
          c.partnerUid,
          c.seekerName,
          c.partnerName,
          c.activityTitle,
          c.lastMessage,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase(),
        relatedUids: [c.seekerUid, c.partnerUid].filter(Boolean),
        relatedThreadId: c.threadId,
        relatedBookingId: bookings.find(
          (b) => b.requestId === c.threadId || b.bookingId === c.threadId
        )?.bookingId,
        relatedRequestId: bookingRequests.find((r) => r.requestId === c.threadId)
          ?.requestId,
      });
    }

    for (const fb of feedbacks) {
      out.push({
        uidKey: `feedback:${fb.feedbackId}`,
        scope: "feedback",
        kindLabel: `Blue Light Feedback (${fb.authorRole})`,
        id: fb.feedbackId,
        title: `${fb.authorName} → ${fb.recipientName} (${fb.blueLights}/5 Blue Lights)`,
        subtitle: fb.comment,
        status: `${fb.blueLights} BLUE LIGHTS`,
        timestampMs: tsMs(fb.createdAt),
        searchBlob: [
          fb.feedbackId,
          fb.bookingId,
          fb.authorUid,
          fb.authorName,
          fb.recipientUid,
          fb.recipientName,
          fb.partnerId,
          fb.comment,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase(),
        relatedBookingId: fb.bookingId,
        relatedUids: [fb.authorUid, fb.recipientUid].filter(Boolean),
        relatedPartnerId: fb.partnerId,
      });
    }

    for (const rev of reviews) {
      out.push({
        uidKey: `review:${rev.reviewId}`,
        scope: "feedback",
        kindLabel: "Public Seeker Review",
        id: rev.reviewId,
        title: `${rev.seekerName} (${rev.rating}/5 Blue Lights) · #${rev.bookingId.slice(-6)}`,
        subtitle: rev.comment,
        status: rev.status.toUpperCase(),
        timestampMs: tsMs(rev.createdAt),
        searchBlob: [
          rev.reviewId,
          rev.bookingId,
          rev.seekerUid,
          rev.seekerName,
          rev.partnerUid,
          rev.partnerId,
          rev.comment,
          rev.status,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase(),
        relatedBookingId: rev.bookingId,
        relatedUids: [rev.seekerUid, rev.partnerUid].filter(Boolean),
        relatedPartnerId: rev.partnerId,
      });
    }

    for (const sl of availabilitySlots) {
      out.push({
        uidKey: `slot:${sl.slotId}`,
        scope: "slot",
        kindLabel: "Partner Time Slot",
        id: sl.slotId,
        title: `${sl.date} (${sl.startTime}–${sl.endTime} IST)`,
        subtitle: `Partner ${sl.partnerId}${
          sl.bookingId ? ` · Booked #${sl.bookingId}` : sl.heldByRequestId ? ` · Held #${sl.heldByRequestId}` : ""
        }`,
        status: sl.status,
        timestampMs: tsMs(sl.updatedAt) || tsMs(sl.createdAt),
        searchBlob: [
          sl.slotId,
          sl.partnerId,
          sl.partnerUid,
          sl.date,
          sl.startTime,
          sl.status,
          sl.bookingId,
          sl.heldByRequestId,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase(),
        relatedBookingId: sl.bookingId,
        relatedRequestId: sl.heldByRequestId,
        relatedUids: [sl.partnerUid].filter(Boolean),
        relatedPartnerId: sl.partnerId,
      });
    }

    for (const al of safetyAlerts) {
      out.push({
        uidKey: `alert:${al.alertId}`,
        scope: "alert_report",
        kindLabel: `Safety ${al.alertType}`,
        id: al.alertId,
        title: `${al.alertType} by ${al.reporterName} at ${al.venue}`,
        subtitle: al.details,
        status: al.status,
        timestampMs: tsMs(al.updatedAt) || tsMs(al.createdAt),
        searchBlob: [
          al.alertId,
          al.bookingId,
          al.reporterUid,
          al.reporterName,
          al.reporterPhone,
          al.venue,
          al.city,
          al.details,
          al.status,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase(),
        relatedBookingId: al.bookingId,
        relatedUids: [al.reporterUid].filter(Boolean),
      });
    }

    for (const rep of reports) {
      out.push({
        uidKey: `report:${rep.reportId}`,
        scope: "alert_report",
        kindLabel: "Content / Safety Report",
        id: rep.reportId,
        title: `${rep.experienceTitle} (${rep.reason})`,
        subtitle: `Reported by ${rep.reporterName}: ${rep.details || "Flagged"}`,
        status: rep.status.toUpperCase(),
        timestampMs: tsMs(rep.updatedAt) || tsMs(rep.createdAt),
        searchBlob: [
          rep.reportId,
          rep.experienceId,
          rep.experienceTitle,
          rep.reporterUid,
          rep.reporterName,
          rep.reason,
          rep.details,
          rep.status,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase(),
        relatedUids: [rep.reporterUid].filter(Boolean),
      });
    }

    for (const n of notifications) {
      out.push({
        uidKey: `notif:${n.notificationId}`,
        scope: "notif_log",
        kindLabel: `Notification (${n.type})`,
        id: n.notificationId,
        title: n.title,
        subtitle: `To ${n.recipientUid} (${n.recipientRole}) · ${n.body}`,
        status: n.isRead ? "READ" : "UNREAD",
        timestampMs: tsMs(n.createdAt),
        searchBlob: [
          n.notificationId,
          n.recipientUid,
          n.type,
          n.title,
          n.body,
          n.relatedBookingId,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase(),
        relatedBookingId: n.relatedBookingId,
        relatedUids: [n.recipientUid].filter(Boolean),
      });
    }

    for (const lg of adminLogs) {
      out.push({
        uidKey: `log:${lg.logId}`,
        scope: "notif_log",
        kindLabel: "Immutable Admin Audit Log",
        id: lg.logId,
        title: `${lg.action} (${lg.targetCollection}/${lg.targetId})`,
        subtitle: `${lg.details || "Admin action"} · By ${lg.adminEmail}`,
        status: "AUDITED",
        timestampMs: tsMs(lg.createdAt),
        searchBlob: [
          lg.logId,
          lg.action,
          lg.targetCollection,
          lg.targetId,
          lg.details,
          lg.adminEmail,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase(),
        relatedBookingId: lg.targetCollection === "bookings" ? lg.targetId : undefined,
        relatedUids: [],
      });
    }

    return out.sort((a, b) => b.timestampMs - a.timestampMs);
  }, [
    bookings,
    bookingRequests,
    payments,
    users,
    canonicalPartners,
    hangoutSessions,
    guardianDispatches,
    chatThreads,
    feedbacks,
    reviews,
    availabilitySlots,
    safetyAlerts,
    reports,
    notifications,
    adminLogs,
    kycDocCounts,
  ]);

  const filteredEntities = useMemo(() => {
    const q = traceQuery.trim().toLowerCase();
    return unifiedEntities.filter((item) => {
      if (scope !== "all" && item.scope !== scope) return false;
      if (!q) return true;
      return item.searchBlob.includes(q);
    });
  }, [unifiedEntities, scope, traceQuery]);

  // Linked 360 Dossier Resolution when an entity is selected
  const dossier = useMemo(() => {
    if (!selectedEntity) return null;

    const uids = new Set(selectedEntity.relatedUids);
    const linkedBooking = selectedEntity.relatedBookingId
      ? bookings.find((b) => b.bookingId === selectedEntity.relatedBookingId) || null
      : null;

    const effectiveReqId =
      selectedEntity.relatedRequestId || linkedBooking?.requestId;
    const linkedRequest = effectiveReqId
      ? bookingRequests.find((r) => r.requestId === effectiveReqId) || null
      : null;

    if (linkedBooking) {
      uids.add(linkedBooking.seekerUid);
      uids.add(linkedBooking.partnerUid);
    }
    if (linkedRequest) {
      uids.add(linkedRequest.seekerUid);
      uids.add(linkedRequest.partnerUid);
    }

    const effectiveBookingId = linkedBooking?.bookingId || selectedEntity.relatedBookingId;
    const linkedPayment = effectiveBookingId
      ? payments.find((p) => p.bookingId === effectiveBookingId) || null
      : null;

    const linkedSession = effectiveBookingId
      ? hangoutSessions.find((s) => s.bookingId === effectiveBookingId) || null
      : null;

    const effectivePartnerId =
      selectedEntity.relatedPartnerId ||
      linkedBooking?.partnerId ||
      linkedRequest?.partnerId;
    const linkedPartner = effectivePartnerId
      ? canonicalPartners.find((p) => p.partnerId === effectivePartnerId) || null
      : Array.from(uids)
          .map((u) => canonicalPartners.find((p) => p.uid === u))
          .find(Boolean) || null;

    const linkedMembers = users.filter((u) => uids.has(u.uid));

    const effectiveThreadId =
      selectedEntity.relatedThreadId ||
      linkedBooking?.requestId ||
      linkedBooking?.bookingId ||
      linkedRequest?.requestId;
    const linkedChat = effectiveThreadId
      ? chatThreads.find((c) => c.threadId === effectiveThreadId) || null
      : chatThreads.find(
          (c) => uids.has(c.seekerUid) && uids.has(c.partnerUid)
        ) || null;

    const linkedDispatches = guardianDispatches.filter(
      (g) =>
        (effectiveBookingId && g.bookingId === effectiveBookingId) ||
        uids.has(g.reporterUid) ||
        uids.has(g.guardianUid)
    );
    const linkedAlerts = safetyAlerts.filter(
      (a) =>
        (effectiveBookingId && a.bookingId === effectiveBookingId) ||
        uids.has(a.reporterUid)
    );
    const linkedFeedbacks = feedbacks.filter(
      (f) =>
        (effectiveBookingId && f.bookingId === effectiveBookingId) ||
        uids.has(f.authorUid) ||
        uids.has(f.recipientUid)
    );
    const linkedReviews = reviews.filter(
      (r) =>
        (effectiveBookingId && r.bookingId === effectiveBookingId) ||
        uids.has(r.seekerUid) ||
        (effectivePartnerId && r.partnerId === effectivePartnerId)
    );
    const linkedSlots = availabilitySlots.filter(
      (sl) =>
        (effectiveBookingId && sl.bookingId === effectiveBookingId) ||
        (effectiveReqId && sl.heldByRequestId === effectiveReqId) ||
        (effectivePartnerId && sl.partnerId === effectivePartnerId)
    );
    const linkedNotifs = notifications.filter(
      (n) =>
        (effectiveBookingId && n.relatedBookingId === effectiveBookingId) ||
        uids.has(n.recipientUid)
    );

    return {
      linkedBooking,
      linkedRequest,
      linkedPayment,
      linkedSession,
      linkedPartner,
      linkedMembers,
      linkedChat,
      linkedDispatches,
      linkedAlerts,
      linkedFeedbacks,
      linkedReviews,
      linkedSlots,
      linkedNotifs,
      sessionBookingIdForEvents: linkedSession?.bookingId || effectiveBookingId || null,
      chatThreadIdForMsgs: linkedChat?.threadId || effectiveThreadId || null,
    };
  }, [
    selectedEntity,
    bookings,
    bookingRequests,
    payments,
    hangoutSessions,
    canonicalPartners,
    users,
    chatThreads,
    guardianDispatches,
    safetyAlerts,
    feedbacks,
    reviews,
    availabilitySlots,
    notifications,
  ]);

  useEffect(() => {
    if (!dossier?.chatThreadIdForMsgs) {
      setInspectedMessages([]);
      return;
    }
    return subscribeHangoutChatMessages(dossier.chatThreadIdForMsgs, setInspectedMessages);
  }, [dossier?.chatThreadIdForMsgs]);

  useEffect(() => {
    if (!dossier?.sessionBookingIdForEvents) {
      setInspectedAuditEvents([]);
      return;
    }
    return subscribeHangoutAuditEvents(
      dossier.sessionBookingIdForEvents,
      setInspectedAuditEvents
    );
  }, [dossier?.sessionBookingIdForEvents]);

  const handleExportTraceSnapshot = () => {
    audio.playClick();
    const snapshot = {
      exportedAtIso: new Date().toISOString(),
      totals: {
        users: users.length,
        canonicalPartners: canonicalPartners.length,
        legacyPartners: legacyPartners.length,
        availabilitySlots: availabilitySlots.length,
        bookingRequests: bookingRequests.length,
        bookings: bookings.length,
        payments: payments.length,
        hangoutSessions: hangoutSessions.length,
        safetyAlerts: safetyAlerts.length,
        guardianDispatches: guardianDispatches.length,
        chatThreads: chatThreads.length,
        feedbacks: feedbacks.length,
        reviews: reviews.length,
        reports: reports.length,
        notifications: notifications.length,
        adminLogs: adminLogs.length,
      },
      data: {
        users,
        canonicalPartners,
        availabilitySlots,
        bookingRequests,
        bookings,
        payments,
        hangoutSessions,
        safetyAlerts,
        guardianDispatches,
        chatThreads,
        feedbacks,
        reviews,
        reports,
        notifications: notifications.slice(0, 200),
        adminLogs: adminLogs.slice(0, 200),
      },
    };
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `happy-hangouts-full-trace-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Unified Search + Cross-Collection Snapshot */}
      <div className="bg-white border border-[#0A2EB8]/15 rounded-3xl p-4 sm:p-6 space-y-4 shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#0A2EB8] block">
              360° Unified Forensics &amp; Audit
            </span>
            <h3 className="font-display text-lg sm:text-2xl font-extrabold text-[#0B1230]">
              Track &amp; Trace Everything ({unifiedEntities.length} Indexed Records)
            </h3>
            <p className="text-xs text-[#475569] mt-0.5">
              Search any UID, Name, Email, Phone, Booking ID, Request, Payment, Chat, Guardian SOS, Slot, Review, or Venue — click any record to inspect its full linked lifecycle.
            </p>
          </div>
          <button
            type="button"
            onClick={handleExportTraceSnapshot}
            className="min-h-[42px] px-4 py-2 rounded-full bg-[#011C92] hover:bg-[#0A2EB8] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Full Trace JSON</span>
          </button>
        </div>

        {/* Live Telemetry Bar (Real Collection Counts) */}
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-xs tabular-nums">
          {[
            { label: "Members", val: users.length, icon: Users },
            { label: "Partners", val: canonicalPartners.length, icon: ShieldCheck },
            { label: "Bookings", val: bookings.length, icon: Calendar },
            { label: "Guardians SOS", val: guardianDispatches.length, icon: ShieldAlert },
            { label: "Live Chats", val: chatThreads.length, icon: MessageCircle },
            { label: "Feedback/Rev", val: feedbacks.length + reviews.length, icon: Sparkles },
          ].map((stat) => {
            const IconComp = stat.icon;
            return (
              <div
                key={stat.label}
                className="p-2.5 sm:p-3 rounded-2xl bg-[#F3F7FF] border border-[#0A2EB8]/12"
              >
                <div className="flex items-center justify-between text-[10px] font-bold text-[#475569]">
                  <span className="truncate">{stat.label}</span>
                  <IconComp className="w-3 h-3 text-[#0A2EB8] shrink-0" />
                </div>
                <p className="font-display text-lg sm:text-xl font-extrabold text-[#0B1230] mt-0.5">
                  {stat.val}
                </p>
              </div>
            );
          })}
        </div>

        {/* Unified Global Search Bar */}
        <div className="flex items-center gap-2 rounded-2xl bg-[#F9FBFF] border border-[#0A2EB8]/20 px-3.5 py-2 focus-within:ring-2 focus-within:ring-[#0A2EB8]/30">
          <Search className="w-4 h-4 text-[#0A2EB8] shrink-0" />
          <input
            type="search"
            value={traceQuery}
            onChange={(e) => setTraceQuery(e.target.value)}
            placeholder="Trace by Booking ID, Name, Email, Phone, Venue, Request, Payment, or Thread ID..."
            className="clean-input flex-1 min-w-0 font-medium text-[#0B1230]"
          />
          {traceQuery && (
            <button
              type="button"
              onClick={() => setTraceQuery("")}
              className="p-1.5 rounded-full hover:bg-white text-[#475569] cursor-pointer"
              aria-label="Clear trace query"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Scrollable Scope Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
          {SCOPE_LABELS.map((item) => {
            const active = scope === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  audio.playClick();
                  setScope(item.id);
                }}
                className={`min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer border transition-colors ${
                  active
                    ? "bg-[#0B1230] text-white border-[#0B1230]"
                    : "bg-white text-[#475569] border-[#0B1230]/12 hover:text-[#0B1230]"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Split Results + Live 360° Connected Lifecycle Dossier */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Feed: Matching Records */}
        <div className="lg:col-span-6 bg-white border border-[#0A2EB8]/15 rounded-3xl overflow-hidden shadow-2xs">
          <div className="px-5 py-3.5 border-b border-[#0A2EB8]/10 flex items-center justify-between gap-2 bg-[#F9FBFF]">
            <span className="text-xs font-extrabold text-[#0B1230]">
              Matched Trace Stream ({filteredEntities.length})
            </span>
            <span className="text-[11px] font-semibold text-[#64748B]">
              Tap any row for 360° trace
            </span>
          </div>

          {filteredEntities.length === 0 ? (
            <div className="p-10 text-center space-y-2 text-xs text-[#475569]">
              <Search className="w-6 h-6 text-[#0A2EB8]/40 mx-auto" />
              <p className="font-bold text-[#0B1230]">No matching records found</p>
              <p>Try clearing your filter or searching another UID, phone, or booking code.</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[650px] overflow-y-auto">
              {filteredEntities.slice(0, 120).map((item) => {
                const isSelected = selectedEntity?.uidKey === item.uidKey;
                return (
                  <button
                    key={item.uidKey}
                    type="button"
                    onClick={() => {
                      audio.playClick();
                      setSelectedEntity(item);
                    }}
                    className={`w-full text-left p-4 transition-colors cursor-pointer space-y-1 ${
                      isSelected ? "bg-[#F3F7FF] border-l-4 border-[#0A2EB8]" : "hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#0A2EB8]">
                        {item.kindLabel} · #{item.id.slice(-8)}
                      </span>
                      <span className="text-[10px] font-extrabold uppercase text-[#0B1230]/80 shrink-0">
                        {item.status}
                      </span>
                    </div>
                    <p className="font-display text-sm font-extrabold text-[#0B1230] line-clamp-1">
                      {item.title}
                    </p>
                    <p className="text-xs text-[#475569] line-clamp-2 leading-relaxed">
                      {item.subtitle}
                    </p>
                    {item.timestampMs > 0 && (
                      <p className="text-[10px] font-semibold text-[#64748B] tabular-nums">
                        {fmtDateTime(item.timestampMs)}
                      </p>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Panel: Connected 360° Lifecycle Inspector */}
        <div className="lg:col-span-6 bg-white border border-[#0A2EB8]/15 rounded-3xl overflow-hidden shadow-2xs">
          {!selectedEntity || !dossier ? (
            <div className="p-10 text-center space-y-3">
              <Activity className="w-8 h-8 text-[#0A2EB8]/45 mx-auto" />
              <h4 className="font-display text-lg font-extrabold text-[#0B1230]">
                Select Any Record to Open Full 360° Trace
              </h4>
              <p className="text-xs text-[#475569] max-w-sm mx-auto leading-relaxed">
                Click any Booking, Request, Payment, Member, Partner, Guardian SOS Dispatch, Chat, or Review on the left to inspect every connected record, chat transcript, Blue Light audit timeline, and KYC sync state.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[690px] overflow-y-auto">
              {/* Header */}
              <div className="hh-dark-grid text-white p-5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#FFC83D]">
                    {selectedEntity.kindLabel}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedEntity(null)}
                    className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
                    aria-label="Close trace dossier"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <h4 className="font-display text-base sm:text-lg font-extrabold leading-snug">
                  {selectedEntity.title}
                </h4>
                <p className="font-mono text-[11px] text-white/75 break-all">
                  ID: {selectedEntity.id} · Status: {selectedEntity.status}
                </p>
              </div>

              {/* Linked Participants & Synced KYC */}
              {dossier.linkedMembers.length > 0 && (
                <div className="p-4 sm:p-5 space-y-2.5 text-xs">
                  <h5 className="font-display text-xs font-extrabold uppercase tracking-wider text-[#0A2EB8] flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5" />
                    <span>Connected Members &amp; Synced KYC ({dossier.linkedMembers.length})</span>
                  </h5>
                  <div className="space-y-2">
                    {dossier.linkedMembers.map((m) => (
                      <div
                        key={m.uid}
                        className="p-3 rounded-2xl bg-[#F9FBFF] border border-[#0A2EB8]/12 space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-[#0B1230]">
                            {m.name} ({m.role})
                          </span>
                          <span className="text-[10px] font-extrabold uppercase text-[#108A54]">
                            {m.kycVerified
                              ? "KYC Synced Verified ✓"
                              : m.govtIdLast4
                              ? `Pending (${m.govtIdType} ••••${m.govtIdLast4})`
                              : "No KYC"}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#475569]">
                          {m.email} · {m.phone || "No phone"} · Emergency:{" "}
                          {m.emergencyContact || "—"}
                        </p>
                        <p className="text-[11px] text-[#0A2EB8] font-semibold">
                          UID: {m.uid} · {m.bluePoints || 0} Blue Points
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Partner Listing Summary */}
              {dossier.linkedPartner && (
                <div className="p-4 sm:p-5 space-y-1.5 text-xs">
                  <h5 className="font-display text-xs font-extrabold uppercase tracking-wider text-[#0A2EB8] flex items-center gap-1.5">
                    <Award className="w-3.5 h-3.5" />
                    <span>Linked Partner Profile</span>
                  </h5>
                  <p className="font-bold text-[#0B1230]">
                    {dossier.linkedPartner.displayName} ({dossier.linkedPartner.city}) · ★{" "}
                    {dossier.linkedPartner.ratingAvg.toFixed(1)} ·{" "}
                    {dossier.linkedPartner.completedCount} completed
                  </p>
                  <p className="text-[#475569]">
                    Hubs: {dossier.linkedPartner.hubs.join(", ")} · Rates: ₹
                    {dossier.linkedPartner.pricing30mInr}/30m · ₹
                    {dossier.linkedPartner.pricing1hInr}/1h · ₹
                    {dossier.linkedPartner.pricing2hInr}/2h
                  </p>
                </div>
              )}

              {/* Linked Request -> Booking -> Payment Chain */}
              {(dossier.linkedRequest || dossier.linkedBooking || dossier.linkedPayment) && (
                <div className="p-4 sm:p-5 space-y-2.5 text-xs">
                  <h5 className="font-display text-xs font-extrabold uppercase tracking-wider text-[#0A2EB8] flex items-center gap-1.5">
                    <IndianRupee className="w-3.5 h-3.5" />
                    <span>Request → Booking → Payment Chain</span>
                  </h5>
                  {dossier.linkedRequest && (
                    <div className="p-3 rounded-2xl bg-[#F3F7FF] space-y-0.5">
                      <p className="font-bold text-[#0B1230]">
                        Request #{dossier.linkedRequest.requestId} ·{" "}
                        {dossier.linkedRequest.status}
                      </p>
                      <p className="text-[#475569]">
                        {dossier.linkedRequest.activityTitle} ·{" "}
                        {dossier.linkedRequest.requestedDate}{" "}
                        {dossier.linkedRequest.requestedStartTime} ·{" "}
                        {dossier.linkedRequest.location}
                      </p>
                    </div>
                  )}
                  {dossier.linkedBooking && (
                    <div className="p-3 rounded-2xl bg-[#F3F7FF] space-y-0.5">
                      <p className="font-bold text-[#0B1230]">
                        Booking #{dossier.linkedBooking.bookingId} ·{" "}
                        {dossier.linkedBooking.status.toUpperCase()}
                      </p>
                      <p className="text-[#475569]">
                        {dossier.linkedBooking.dayLabel} ·{" "}
                        {dossier.linkedBooking.startHour} · Gross ₹
                        {dossier.linkedBooking.chargedPriceInr} (Fee ₹
                        {dossier.linkedBooking.platformFeeInr} / Net ₹
                        {dossier.linkedBooking.partnerPayoutInr})
                      </p>
                    </div>
                  )}
                  {dossier.linkedPayment && (
                    <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-0.5">
                      <p className="font-bold text-emerald-950">
                        Payment #{dossier.linkedPayment.paymentId} ·{" "}
                        {dossier.linkedPayment.status} (Payout:{" "}
                        {dossier.linkedPayment.payoutStatus})
                      </p>
                      <p className="text-emerald-900 font-mono text-[11px]">
                        Gateway:{" "}
                        {dossier.linkedPayment.gatewayPaymentId ||
                          dossier.linkedPayment.gatewayOrderId}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Live Chat Transcript Inspector */}
              <div className="p-4 sm:p-5 space-y-2.5 text-xs">
                <h5 className="font-display text-xs font-extrabold uppercase tracking-wider text-[#0A2EB8] flex items-center gap-1.5">
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>
                    Hangout Chat Transcript ({inspectedMessages.length} message
                    {inspectedMessages.length === 1 ? "" : "s"})
                  </span>
                </h5>
                {inspectedMessages.length === 0 ? (
                  <p className="text-[#64748B]">
                    No chat messages recorded for this thread yet.
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto p-3 rounded-2xl bg-[#F9FBFF] border border-[#0B1230]/10">
                    {inspectedMessages.map((msg) => (
                      <div key={msg.messageId} className="text-xs leading-relaxed">
                        <span className="font-bold text-[#0A2EB8]">
                          {msg.senderName} ({msg.senderRole}):
                        </span>{" "}
                        <span className="text-[#0B1230]">{msg.text}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Blue Light Session + Audit Events Timeline */}
              {(dossier.linkedSession || inspectedAuditEvents.length > 0) && (
                <div className="p-4 sm:p-5 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <h5 className="font-display text-xs font-extrabold uppercase tracking-wider text-[#0A2EB8] flex items-center gap-1.5">
                      <Radio className="w-3.5 h-3.5" />
                      <span>Blue Light Verification &amp; Audit Timeline</span>
                    </h5>
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#64748B]">
                      <Lock className="w-3 h-3" />
                      <span>Meeting PINs Private</span>
                    </span>
                  </div>
                  {dossier.linkedSession && (
                    <div className="p-3 rounded-2xl bg-[#F3F7FF] space-y-1">
                      <p className="font-bold text-[#0B1230]">
                        Status: {dossier.linkedSession.status} · SOS:{" "}
                        {dossier.linkedSession.sosStatus}
                      </p>
                      <p className="text-[#475569] tabular-nums">
                        Started: {fmtDateTime(dossier.linkedSession.startedAtMs)} · Ended:{" "}
                        {fmtDateTime(dossier.linkedSession.endedAtMs)} · +
                        {dossier.linkedSession.bluePointsAwarded} pts
                      </p>
                    </div>
                  )}
                  {inspectedAuditEvents.length > 0 && (
                    <div className="space-y-1.5 max-h-40 overflow-y-auto">
                      {inspectedAuditEvents.map((ev) => (
                        <div
                          key={ev.eventId}
                          className="p-2.5 rounded-xl bg-[#F9FBFF] border border-[#0A2EB8]/10 text-[11px]"
                        >
                          <span className="font-extrabold text-[#0A2EB8]">
                            {ev.eventType}
                          </span>{" "}
                          · <span className="font-bold">{ev.actorName}</span>: {ev.summary}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Safety Alerts & Guardian Dispatches */}
              {(dossier.linkedAlerts.length > 0 || dossier.linkedDispatches.length > 0) && (
                <div className="p-4 sm:p-5 space-y-2.5 text-xs bg-rose-50/40">
                  <h5 className="font-display text-xs font-extrabold uppercase tracking-wider text-rose-800 flex items-center gap-1.5">
                    <ShieldAlert className="w-3.5 h-3.5" />
                    <span>SOS Alerts &amp; Blue Light Guardians Dispatches</span>
                  </h5>
                  {dossier.linkedDispatches.map((g) => (
                    <div
                      key={g.dispatchId}
                      className="p-3 rounded-2xl bg-white border border-rose-200 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-rose-950">
                          Guardian: {g.guardianName} ↔ Reporter: {g.reporterName}
                        </span>
                        <span className="font-extrabold uppercase text-[10px] text-rose-700">
                          {g.status}
                        </span>
                      </div>
                      <p className="text-[#475569]">
                        <MapPin className="w-3 h-3 inline mr-1" />
                        {g.venue} · Phone: {g.reporterPhone || "—"}
                      </p>
                      {g.lat !== undefined && g.lng !== undefined && (
                        <a
                          href={`https://www.google.com/maps?q=${g.lat},${g.lng}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[#0A2EB8] font-bold underline inline-block"
                        >
                          Open Shared GPS ({g.lat.toFixed(4)}, {g.lng.toFixed(4)}) →
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Feedback & Public Reviews */}
              {(dossier.linkedFeedbacks.length > 0 || dossier.linkedReviews.length > 0) && (
                <div className="p-4 sm:p-5 space-y-2.5 text-xs">
                  <h5 className="font-display text-xs font-extrabold uppercase tracking-wider text-[#0A2EB8] flex items-center gap-1.5">
                    <Flag className="w-3.5 h-3.5" />
                    <span>1–5 Blue Lights Feedback &amp; Reviews</span>
                  </h5>
                  {dossier.linkedFeedbacks.map((fb) => (
                    <div
                      key={fb.feedbackId}
                      className="p-3 rounded-2xl bg-[#F9FBFF] border border-[#0A2EB8]/10 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold">
                          {fb.authorName} ({fb.authorRole}) → {fb.recipientName}
                        </span>
                        <BlueLightOrbs rating={fb.blueLights} size="xs" showLabel />
                      </div>
                      <p className="text-[#475569]">{fb.comment}</p>
                    </div>
                  ))}
                  {dossier.linkedReviews.map((rev) => (
                    <div
                      key={rev.reviewId}
                      className="p-3 rounded-2xl bg-[#F3F7FF] border border-[#0A2EB8]/10 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold">
                          Review by {rev.seekerName} ({rev.status})
                        </span>
                        <BlueLightOrbs rating={rev.rating} size="xs" showLabel />
                      </div>
                      <p className="text-[#475569]">{rev.comment}</p>
                    </div>
                  ))}
                </div>
              )}

              {/* Notifications & Slots Tail */}
              {dossier.linkedNotifs.length > 0 && (
                <div className="p-4 sm:p-5 space-y-2 text-xs">
                  <h5 className="font-display text-xs font-extrabold uppercase tracking-wider text-[#0A2EB8] flex items-center gap-1.5">
                    <Bell className="w-3.5 h-3.5" />
                    <span>Recent Dispatched Notifications ({dossier.linkedNotifs.length})</span>
                  </h5>
                  <div className="space-y-1.5 max-h-36 overflow-y-auto">
                    {dossier.linkedNotifs.slice(0, 8).map((n) => (
                      <div
                        key={n.notificationId}
                        className="p-2 rounded-xl bg-[#F9FBFF] text-[11px] flex items-center justify-between gap-2"
                      >
                        <span className="truncate font-semibold text-[#0B1230]">
                          {n.title} · {n.body}
                        </span>
                        <span className="uppercase text-[10px] font-bold text-[#0A2EB8] shrink-0">
                          {n.isRead ? "READ" : "UNREAD"}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
