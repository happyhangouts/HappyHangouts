import React, { useState } from "react";
import { X, CheckCircle2, MessageCircle } from "lucide-react";
import { doc, serverTimestamp, setDoc } from "firebase/firestore";
import { Link } from "react-router-dom";
import { db, handleFirestoreError, OperationType } from "../lib/firebase";

const WAITLIST_ACTIVITIES = [
  "Badminton & Sports",
  "Café Chess & Board Games",
  "Morning Run or Walk",
  "Weekend Hike",
  "Photo Walk",
  "Coffee & Conversation",
  "Startup Idea Chat",
  "Co-working / Study",
  "Art Gallery & Museum",
  "Language Practice",
];

interface WaitlistModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultCity?: "Gurugram" | "Delhi";
}

export const WaitlistModal: React.FC<WaitlistModalProps> = ({
  isOpen,
  onClose,
  defaultCity = "Gurugram",
}) => {
  const [name, setName] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [city, setCity] = useState<"Gurugram" | "Delhi">(defaultCity);
  const [activities, setActivities] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  if (!isOpen) return null;

  const toggleActivity = (activity: string) => {
    setActivities((prev) =>
      prev.includes(activity) ? prev.filter((a) => a !== activity) : [...prev, activity]
    );
  };

  const handleClose = () => {
    setError(null);
    setSubmitted(false);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    const cleanedPhone = whatsapp.replace(/\D/g, "");

    if (trimmedName.length < 2 || trimmedName.length > 80) {
      setError("Please enter your name (2–80 characters).");
      return;
    }

    if (cleanedPhone.length < 10 || cleanedPhone.length > 15) {
      setError("Please enter a valid WhatsApp number (10–15 digits).");
      return;
    }

    if (activities.length === 0) {
      setError("Please pick at least one activity you're interested in.");
      return;
    }

    setSubmitting(true);
    try {
      const randomPart =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID().replace(/-/g, "").slice(0, 16)
          : Math.random().toString(36).slice(2, 12);
      const entryId = `wl_${Date.now()}_${randomPart}`;
      const path = `waitlist/${entryId}`;

      await setDoc(doc(db, "waitlist", entryId), {
        entryId,
        name: trimmedName,
        whatsappNumber: cleanedPhone,
        city,
        activities: activities.slice(0, 10),
        createdAt: serverTimestamp(),
      }).catch((err) => {
        handleFirestoreError(err, OperationType.CREATE, path);
        throw err;
      });

      setSubmitted(true);
      setName("");
      setWhatsapp("");
      setActivities([]);
    } catch {
      setError("Could not save your waitlist request right now. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="waitlist-modal-title"
    >
      <div className="relative w-full max-w-lg rounded-2xl bg-white shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 bg-white border-b border-slate-100 rounded-t-2xl">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#0021A5]">
              Gurugram and Delhi
            </p>
            <h2
              id="waitlist-modal-title"
              className="text-lg font-extrabold text-slate-900 leading-tight"
            >
              Join the waitlist
            </h2>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
            aria-label="Close waitlist form"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5">
          {submitted ? (
            <div className="text-center py-6 space-y-4">
              <div className="mx-auto w-12 h-12 rounded-full bg-[#3BACFD]/15 flex items-center justify-center text-[#0021A5]">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-lg font-extrabold text-slate-900">
                  You&apos;re on the list
                </h3>
                <p className="text-sm text-slate-600 max-w-sm mx-auto leading-relaxed">
                  We&apos;ll message you on WhatsApp when a Hangout Partner who matches your
                  activities goes live in {city}.
                </p>
              </div>
              <button
                type="button"
                onClick={handleClose}
                className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-[#0021A5] hover:bg-[#001980] text-white text-sm font-bold transition-colors"
              >
                Done
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                Tell us what you&apos;d like to do and we&apos;ll WhatsApp you when someone
                who matches is live.
              </p>

              <div className="space-y-1.5">
                <label
                  htmlFor="waitlist-name"
                  className="block text-xs font-bold text-slate-800"
                >
                  Name
                </label>
                <input
                  id="waitlist-name"
                  type="text"
                  required
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your full name"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0021A5] focus:outline-none focus:ring-2 focus:ring-[#3BACFD]/30"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="waitlist-whatsapp"
                  className="block text-xs font-bold text-slate-800"
                >
                  WhatsApp number
                </label>
                <div className="relative">
                  <MessageCircle className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="waitlist-whatsapp"
                    type="tel"
                    inputMode="tel"
                    required
                    maxLength={15}
                    value={whatsapp}
                    onChange={(e) => setWhatsapp(e.target.value)}
                    placeholder="e.g. 9876543210"
                    className="w-full rounded-xl border border-slate-300 pl-10 pr-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0021A5] focus:outline-none focus:ring-2 focus:ring-[#3BACFD]/30"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-bold text-slate-800">City</span>
                <div className="grid grid-cols-2 gap-2.5">
                  {(["Gurugram", "Delhi"] as const).map((option) => {
                    const selected = city === option;
                    return (
                      <button
                        key={option}
                        type="button"
                        onClick={() => setCity(option)}
                        className={[
                          "rounded-xl px-4 py-2.5 text-sm font-bold border transition-colors",
                          selected
                            ? "bg-[#0021A5] border-[#0021A5] text-white"
                            : "bg-white border-slate-300 text-slate-700 hover:border-[#0021A5]",
                        ].join(" ")}
                      >
                        {option}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <span className="block text-xs font-bold text-slate-800">
                  Activities you&apos;re interested in
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {WAITLIST_ACTIVITIES.map((activity) => {
                    const checked = activities.includes(activity);
                    return (
                      <label
                        key={activity}
                        className={[
                          "flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-semibold cursor-pointer transition-colors",
                          checked
                            ? "border-[#0021A5] bg-[#0021A5]/5 text-[#0021A5]"
                            : "border-slate-200 bg-white text-slate-700 hover:border-slate-300",
                        ].join(" ")}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleActivity(activity)}
                          className="accent-[#0021A5] rounded"
                        />
                        <span className="leading-snug">{activity}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {error && (
                <p className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs font-semibold text-red-700">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-xl bg-[#0021A5] hover:bg-[#001980] disabled:opacity-60 px-5 py-3 text-sm font-extrabold text-white transition-colors"
              >
                {submitting ? "Saving..." : "Join the waitlist"}
              </button>

              <p className="text-[11px] text-slate-500 leading-relaxed text-center">
                We only use your details to notify you when matching Hangout Partners go live,
                as explained in our{" "}
                <Link to="/privacy" onClick={handleClose} className="text-[#0021A5] underline">
                  Privacy Policy
                </Link>
                .
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
