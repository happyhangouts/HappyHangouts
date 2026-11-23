import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Flag,
  ShieldCheck,
  X,
} from "lucide-react";
import { motion } from "motion/react";
import type { CompanionProfile } from "../App";
import { useAuth } from "../contexts/AuthContext";
import {
  OFFICIAL_EMAIL,
  OFFICIAL_WHATSAPP_PHONE,
} from "../lib/firebase";
import {
  REPORT_REASON_LABELS,
  REPORT_REASON_OPTIONS,
  ReportReason,
  createContentReportRecord,
} from "../lib/reports";
import { audio } from "../utils/audio";

interface ReportExperienceModalProps {
  experience: CompanionProfile | null;
  onClose: () => void;
  onSubmitted: (experienceId: string) => void;
}

export default function ReportExperienceModal({
  experience,
  onClose,
  onSubmitted,
}: ReportExperienceModalProps) {
  const { firebaseUser, userProfile } = useAuth();

  const [reason, setReason] = useState<ReportReason>("inappropriate_content");
  const [details, setDetails] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);

  useEffect(() => {
    if (experience) {
      setReason("inappropriate_content");
      setDetails("");
      setGuestEmail(firebaseUser?.email || userProfile?.email || "");
      setErrorMsg(null);
      setSubmittedRef(null);
    }
  }, [experience, firebaseUser, userProfile]);

  if (!experience) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (reason === "other" && details.trim().length < 5) {
      audio.playToggle();
      setErrorMsg("Please add a short note describing the safety issue (at least 5 characters).");
      return;
    }

    setSubmitting(true);
    audio.playClick();

    const reporterEmail =
      firebaseUser?.email ||
      userProfile?.email ||
      guestEmail.trim() ||
      "guest-safety-report@happyhangouts.life";
    const reporterName =
      userProfile?.name ||
      firebaseUser?.displayName ||
      "Community Visitor";

    let refCode = `REP-${Date.now().toString().slice(-5)}`;

    try {
      // Persist to Firestore if authenticated with verified email
      if (firebaseUser && firebaseUser.emailVerified) {
        const created = await createContentReportRecord({
          experienceId: experience.id,
          experienceTitle: experience.experienceTitle,
          partnerName: experience.name,
          categoryLabel: experience.categoryLabel,
          city: experience.city,
          reason,
          details: details.trim(),
          reporterUid: firebaseUser.uid,
          reporterName,
          reporterEmail,
        });
        refCode = created.reportId;
      }

      // Always notify team endpoint (+91 72178 13236 / happyhangouts.life@gmail.com)
      await fetch("/api/submit-lead", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          form_type: "Safety Content Report",
          name: reporterName,
          email: reporterEmail,
          city: experience.city,
          location_area: experience.location,
          interests: `${experience.experienceTitle} (${experience.id}) · Reason: ${REPORT_REASON_LABELS[reason]}${
            details.trim() ? ` · Notes: ${details.trim()}` : ""
          }`,
          report_ref: refCode,
        }),
      }).catch(() => {});

      audio.playSuccess();
      setSubmittedRef(refCode);
      onSubmitted(experience.id);
    } catch (err: any) {
      setErrorMsg(err?.message || "Could not submit your report. Please try again or contact us on WhatsApp.");
    } finally {
      setSubmitting(false);
    }
  };

  const waEscalateUrl = `https://wa.me/${OFFICIAL_WHATSAPP_PHONE}?text=${encodeURIComponent(
    `Hi Happy Hangouts Safety Team, reporting experience "${experience.experienceTitle}" (${experience.id}, ${experience.city}) for ${REPORT_REASON_LABELS[reason]}${
      details.trim() ? `: ${details.trim()}` : "."
    }`
  )}`;

  return (
    <div className="fixed inset-0 z-50 bg-[#0B1230]/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 12 }}
        className="bg-white border border-[#0B1230]/15 rounded-2xl max-w-md w-full shadow-2xl overflow-hidden max-h-[92vh] flex flex-col my-auto text-[#0B1230]"
      >
        {/* Clean Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-[#0B1230]/10 flex items-center justify-between gap-3 bg-[#F8FAFC]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 border border-rose-200 flex items-center justify-center shrink-0">
              <Flag className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#475569] block">
                Community Safety
              </span>
              <h3 className="font-serif text-lg font-semibold text-[#0B1230] leading-tight truncate">
                Report Experience
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              audio.playClick();
              onClose();
            }}
            aria-label="Close report dialog"
            className="w-8 h-8 rounded-full border border-[#0B1230]/12 bg-white hover:bg-slate-50 text-[#475569] flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6 overflow-y-auto space-y-4">
          {/* Reported Experience Context */}
          <div className="bg-[#F8FAFC] border border-[#0B1230]/8 rounded-xl p-3.5 text-xs space-y-0.5">
            <span className="text-[11px] font-semibold text-[#0A2EB8] block">
              {experience.categoryLabel} · {experience.city}
            </span>
            <p className="font-serif text-base font-semibold text-[#0B1230]">
              {experience.experienceTitle}
            </p>
            <p className="text-[#475569] truncate">{experience.location}</p>
          </div>

          {submittedRef ? (
            <div className="space-y-4 py-2 text-center">
              <div className="w-11 h-11 rounded-full bg-[#19C37D]/15 text-[#19C37D] flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <h4 className="font-serif text-xl font-semibold text-[#0B1230]">
                  Report Submitted
                </h4>
                <p className="text-xs text-[#475569] leading-relaxed">
                  Thank you for keeping Happy Hangouts safe. Our safety &amp; moderation team (
                  {OFFICIAL_EMAIL} / +91 72178 13236) reviews every submitted report.
                </p>
                <p className="font-mono text-[11px] font-semibold text-[#0A2EB8]">
                  Reference: {submittedRef}
                </p>
              </div>

              <div className="space-y-2 pt-2">
                <a
                  href={waEscalateUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block w-full py-2.5 px-4 rounded-full border border-[#0B1230]/15 hover:border-[#0A2EB8] text-xs font-semibold text-[#0B1230] transition-colors"
                >
                  Send Urgent Details on WhatsApp (+91 72178 13236)
                </a>
                <button
                  type="button"
                  onClick={onClose}
                  className="btn w-full py-2.5 text-xs"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-[#0B1230]">
                  What are you reporting? *
                </label>
                <div className="space-y-1.5">
                  {REPORT_REASON_OPTIONS.map((opt) => {
                    const selected = reason === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          audio.playClick();
                          setReason(opt.id);
                        }}
                        className={`w-full text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                          selected
                            ? "border-[#0A2EB8] bg-[#F3F7FF]"
                            : "border-[#0B1230]/12 bg-white hover:border-[#0B1230]/30"
                        }`}
                      >
                        <span className="block text-xs font-semibold text-[#0B1230]">
                          {opt.label}
                        </span>
                        <span className="block text-[11px] text-[#475569] mt-0.5">
                          {opt.description}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0B1230] mb-1">
                  Additional Details {reason === "other" ? "*" : "(Optional)"}
                </label>
                <textarea
                  rows={3}
                  maxLength={500}
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  placeholder="Share any context to help our team investigate..."
                  className="w-full text-xs resize-none"
                />
                <span className="block text-right text-[10px] text-[#475569] mt-0.5 tabular-nums">
                  {details.length}/500
                </span>
              </div>

              {!firebaseUser && (
                <div>
                  <label className="block text-xs font-semibold text-[#0B1230] mb-1">
                    Your Email (Optional, for follow-up)
                  </label>
                  <input
                    type="email"
                    maxLength={120}
                    value={guestEmail}
                    onChange={(e) => setGuestEmail(e.target.value)}
                    placeholder="you@gmail.com"
                    className="w-full text-xs"
                  />
                </div>
              )}

              {errorMsg && (
                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-medium flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 py-2.5 px-4 rounded-full border border-[#0B1230]/15 text-xs font-semibold text-[#475569] hover:text-[#0B1230] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-[1.5] py-2.5 px-5 rounded-full bg-[#0B1230] hover:bg-[#011C92] disabled:opacity-60 text-white text-xs font-bold cursor-pointer transition-colors"
                >
                  {submitting ? "Submitting..." : "Submit Safety Report"}
                </button>
              </div>
            </form>
          )}
        </div>

        <div className="bg-[#F8FAFC] border-t border-[#0B1230]/8 px-5 py-2.5 text-[11px] text-[#475569] flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-[#19C37D] shrink-0" />
          <span>Reports are reviewed confidentially by our safety team.</span>
        </div>
      </motion.div>
    </div>
  );
}
