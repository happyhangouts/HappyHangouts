import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, CheckCircle2, ShieldCheck } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { SiteFooter } from "../components/SiteFooter";

const WHO_CAN_APPLY = [
  "18 or older",
  "Lives in Gurugram or Delhi",
  "Has a government ID",
  "Has a real interest or skill to share",
  "Comfortable meeting only in public places",
];

const HOW_IT_WORKS = [
  "Apply in about 5 minutes.",
  "ID check and a short call with our team.",
  "Add your activities, your rate and your weekly slots.",
  "Accept only the requests you want.",
  "Get paid by UPI [within X days] after each hangout.",
];

const PARTNER_RULES = [
  "Public venues only",
  "No romantic or sexual services",
  "Keep chats and payments on Happy Hangouts",
  "You can decline any request",
  "Report anything that feels off and we act on it",
];

export const PartnerInfoPage: React.FC = () => {
  const navigate = useNavigate();
  const { firebaseUser } = useAuth();

  const handleApplyClick = () => {
    if (firebaseUser) {
      navigate("/partner");
    } else {
      navigate("/auth?tab=signup&role=partner");
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900">
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="inline-flex items-center gap-2.5">
            <img
              src="/assets/aistudio/Happy_Hangouts_Logo_1d102f6e.jpg"
              alt="Happy Hangouts"
              className="w-9 h-9 rounded-lg object-cover border border-slate-200"
            />
            <span className="text-base font-extrabold tracking-tight text-[#0021A5]">
              Happy Hangouts
            </span>
          </Link>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 hover:text-[#0021A5] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Home
          </Link>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero */}
        <section className="bg-[#0021A5] text-white">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
            <p className="text-xs font-bold uppercase tracking-widest text-[#3BACFD] mb-3">
              Gurugram and Delhi · Hangout Partners
            </p>
            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight max-w-3xl">
              Earn from what you already enjoy doing
            </h1>
            <p className="mt-4 text-base sm:text-lg text-blue-100 leading-relaxed max-w-2xl">
              Play badminton, run, walk, love cafés or talk startups? Host short hangouts in
              public places around Gurugram and Delhi, set your own rate and keep 100% — seekers pay a 10% platform fee plus 18% GST on that fee.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleApplyClick}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-[#3BACFD] hover:bg-[#2998ea] text-[#0021A5] font-extrabold text-sm sm:text-base transition-colors"
              >
                Apply as a Hangout Partner
                <ArrowRight className="w-4 h-4" />
              </button>
              <Link
                to="/community-guidelines"
                className="inline-flex items-center px-4 py-3.5 rounded-xl border border-white/25 hover:bg-white/10 text-white font-bold text-sm transition-colors"
              >
                Read Community Guidelines
              </Link>
            </div>
          </div>
        </section>

        {/* Sections */}
        <section className="max-w-5xl mx-auto px-4 sm:px-6 py-12 sm:py-14 space-y-10">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Who can apply */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-6">
              <h2 className="text-xl font-extrabold text-[#0021A5] mb-4">Who can apply</h2>
              <ul className="space-y-3">
                {WHO_CAN_APPLY.map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-sm text-slate-800">
                    <CheckCircle2 className="w-4 h-4 text-[#0021A5] shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Rules */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6">
              <h2 className="text-xl font-extrabold text-[#0021A5] mb-4">Rules</h2>
              <ul className="space-y-3">
                {PARTNER_RULES.map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-sm text-slate-800">
                    <ShieldCheck className="w-4 h-4 text-[#3BACFD] shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* How it works */}
          <div className="rounded-2xl border border-[#0021A5]/15 bg-[#0021A5]/[0.03] p-6 sm:p-8">
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#0021A5] mb-5">
              How it works
            </h2>
            <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {HOW_IT_WORKS.map((step, index) => (
                <li
                  key={step}
                  className="rounded-xl bg-white border border-slate-200 p-4 flex items-start gap-3"
                >
                  <span className="w-7 h-7 rounded-lg bg-[#0021A5] text-white text-xs font-extrabold flex items-center justify-center shrink-0">
                    {index + 1}
                  </span>
                  <span className="text-sm font-medium text-slate-800 leading-relaxed">
                    {step}
                  </span>
                </li>
              ))}
            </ol>
          </div>

          {/* Bottom CTA */}
          <div className="rounded-2xl bg-[#0021A5] text-white p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-5">
            <div>
              <h2 className="text-xl font-extrabold">Ready to host your first hangout?</h2>
              <p className="text-sm text-blue-100 mt-1">
                Happy Hangouts is for shared activities in public places only.
              </p>
            </div>
            <button
              type="button"
              onClick={handleApplyClick}
              className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-[#3BACFD] hover:bg-[#2998ea] text-[#0021A5] font-extrabold text-sm whitespace-nowrap transition-colors"
            >
              Apply as a Hangout Partner
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </section>
      </main>

      <SiteFooter variant="dark" />
    </div>
  );
};
