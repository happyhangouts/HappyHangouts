import React from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { SiteFooter } from "../components/SiteFooter";

export const SafeCheckInPage: React.FC = () => {
  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900">
      <header className="sticky top-0 z-30 bg-[#0021A5] text-white border-b border-white/10">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <Link to="/" className="inline-flex items-center gap-2.5">
            <img
              src="/assets/aistudio/Happy_Hangouts_Logo_1d102f6e.jpg"
              alt="Happy Hangouts — Akele Kyu? Happy Hangouts Hai Na!"
              className="w-8 h-8 rounded-lg object-cover border border-white/25 bg-white"
            />
            <span className="font-display text-base font-extrabold tracking-tight text-white">
              Happy Hangouts
            </span>
          </Link>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-white/90 hover:text-[#3BACFD] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </Link>
        </div>
      </header>

      <main className="flex-1 max-w-4xl mx-auto w-full px-4 sm:px-6 py-10 sm:py-14 space-y-8">
        <div className="space-y-3">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-[#0021A5]">
            Gurugram and Delhi · Public places only
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-[#0021A5] tracking-tight">
            Safe check-in
          </h1>
          <p className="text-sm sm:text-base text-slate-700 leading-relaxed max-w-2xl">
            Every hangout starts with both participants meeting at a public venue and
            exchanging private check-in codes together.
          </p>
        </div>

        <section className="rounded-2xl border border-[#0021A5]/15 bg-[#0021A5]/[0.03] p-6 sm:p-8 space-y-5">
          <div className="flex items-center gap-2.5 text-[#0021A5]">
            <ShieldCheck className="w-5 h-5" />
            <h2 className="font-display text-xl font-extrabold">How alerts work</h2>
          </div>

          <div className="space-y-3">
            <div className="rounded-xl bg-white border border-slate-200 p-4">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#0021A5]">
                What triggers an alert
              </p>
              <p className="text-sm text-slate-700 mt-1">
                [TO CONFIRM] — Exact alert trigger conditions (such as tapping the alert
                button during an active hangout or missed check-in).
              </p>
            </div>

            <div className="rounded-xl bg-white border border-slate-200 p-4">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#0021A5]">
                Who receives it
              </p>
              <p className="text-sm text-slate-700 mt-1">
                [TO CONFIRM] — Who is notified when an alert is triggered (safety team,
                emergency contact, or other responder).
              </p>
            </div>

            <div className="rounded-xl bg-white border border-slate-200 p-4">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#0021A5]">
                What they do
              </p>
              <p className="text-sm text-slate-700 mt-1">
                [TO CONFIRM] — The exact steps taken after an alert is received, including
                response times and escalation procedure.
              </p>
            </div>
          </div>
        </section>

        <div className="flex flex-wrap gap-3">
          <Link
            to="/safety"
            className="min-h-[42px] px-5 rounded-full bg-[#0021A5] hover:bg-[#001980] text-white text-xs font-extrabold inline-flex items-center"
          >
            Read Safety Guidelines
          </Link>
          <Link
            to="/contact"
            className="min-h-[42px] px-5 rounded-full bg-[#3BACFD] hover:bg-[#2998ea] text-[#0021A5] text-xs font-extrabold inline-flex items-center"
          >
            Contact Support
          </Link>
        </div>
      </main>

      <SiteFooter variant="dark" />
    </div>
  );
};
