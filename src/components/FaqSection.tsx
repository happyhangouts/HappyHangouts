import React, { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { ChevronDown, Search, HelpCircle } from "lucide-react";
import { audio } from "../utils/audio";

export type FaqCategory =
  | "pricing"
  | "safety"
  | "cancellations"
  | "payouts"
  | "partner_rules";

export interface FaqItem {
  id: string;
  category: FaqCategory;
  categoryLabel: string;
  question: string;
  answer: string;
}

const FAQ_DATA: FaqItem[] = [
  {
    id: "pricing-how-it-works",
    category: "pricing",
    categoryLabel: "Pricing",
    question: "How is pricing calculated?",
    answer:
      "Each activity uses one rate per 30 minutes set by the Hangout Partner. There is 0% commission deducted from partners—seekers pay the partner's rate plus a 10% platform fee and 18% GST on the platform fee. Your total is shown before booking. Partner's time only. Tickets, food and court fees are paid separately.",
  },
  {
    id: "pricing-gst",
    category: "pricing",
    categoryLabel: "Pricing",
    question: "How is GST calculated?",
    answer:
      "We charge a 10% platform fee on each booking instead of taking commission from Hangout Partners. 18% GST is applicable only on our 10% platform fee (for example, on a ₹200 hangout: ₹200 goes to the partner, ₹20 platform fee, ₹4 GST on the fee, total ₹224).",
  },
  {
    id: "safety-public-places",
    category: "safety",
    categoryLabel: "Safety",
    question: "How does Safe check-in work at the venue?",
    answer:
      "Both participants meet at a public place in Gurugram or Delhi and exchange private codes in person to start Safe check-in. What triggers an alert, who receives it, and what they do are being finalized. [TO CONFIRM]",
  },
  {
    id: "safety-verification",
    category: "safety",
    categoryLabel: "Safety",
    question: "How are Hangout Partners verified?",
    answer:
      "Hangout Partners complete identity verification (KYC) and a short call with our team before going live. Exact verification steps and document retention rules are being finalized. [TO CONFIRM]",
  },
  {
    id: "cancellations-seeker",
    category: "cancellations",
    categoryLabel: "Cancellations",
    question: "What is the cancellation and refund policy?",
    answer:
      "Cancellation cut-off windows, fee deductions (if any), and refund timelines for Seekers and Hangout Partners are currently being finalized. [TO CONFIRM]",
  },
  {
    id: "cancellations-no-show",
    category: "cancellations",
    categoryLabel: "Cancellations",
    question: "What happens if a Hangout Partner cancels or does not show up?",
    answer:
      "Exact refund amounts, rebooking options, and payout timelines for missed sessions are being finalized. [TO CONFIRM]",
  },
  {
    id: "payouts-schedule",
    category: "payouts",
    categoryLabel: "Payouts",
    question: "How and when do Hangout Partners get paid?",
    answer:
      "Hangout Partners keep 100% of their rate (zero commission deducted) and are paid by UPI [within X days] after each completed hangout. Seekers pay a 10% platform fee plus 18% GST on that fee. Final payout settlement schedule, TDS deductions (if applicable), and minimum payout rules are to be confirmed. [TO CONFIRM]",
  },
  {
    id: "partner-rules-allowed",
    category: "partner_rules",
    categoryLabel: "What partners can and can't do",
    question: "What can Hangout Partners do?",
    answer:
      "Partners can host shared activities such as badminton, running, photo walks, café chess or startup conversations in public places in Gurugram and Delhi, set their own rate per 30 minutes, choose their weekly slots, and decline any request. [TO CONFIRM]",
  },
  {
    id: "partner-rules-not-allowed",
    category: "partner_rules",
    categoryLabel: "What partners can and can't do",
    question: "What can't Hangout Partners do?",
    answer:
      "Partners cannot offer dating, romantic, or sexual services, meet in private residences, or move chats and payments off Happy Hangouts. Anyone who breaks these rules is removed. Additional policy details are being finalized. [TO CONFIRM]",
  },
];

const CATEGORY_TABS: { id: "all" | FaqCategory; label: string }[] = [
  { id: "all", label: "All Topics" },
  { id: "pricing", label: "Pricing" },
  { id: "safety", label: "Safety" },
  { id: "cancellations", label: "Cancellations" },
  { id: "payouts", label: "Payouts" },
  { id: "partner_rules", label: "Partner rules" },
];

interface FaqSectionProps {
  onJoinWaitlist?: () => void;
}

export default function FaqSection({ onJoinWaitlist }: FaqSectionProps) {
  const [openId, setOpenId] = useState<string | null>("pricing-how-it-works");
  const [activeCategory, setActiveCategory] = useState<"all" | FaqCategory>("all");
  const [searchQuery, setSearchQuery] = useState("");

  const toggleAccordion = (id: string) => {
    audio.playClick();
    setOpenId((prev) => (prev === id ? null : id));
  };

  const filteredFaqs = FAQ_DATA.filter((faq) => {
    const matchesCategory = activeCategory === "all" || faq.category === activeCategory;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      faq.question.toLowerCase().includes(q) ||
      faq.answer.toLowerCase().includes(q) ||
      faq.categoryLabel.toLowerCase().includes(q);
    return matchesCategory && matchesSearch;
  });

  return (
    <section
      id="faq"
      className="py-12 sm:py-16 bg-[#0021A5]/[0.03] border-t border-slate-200 text-left"
    >
      <div className="max-w-4xl mx-auto px-4 sm:px-6 space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1.5 max-w-xl">
            <p className="text-[11px] font-extrabold tracking-[0.16em] uppercase text-[#0021A5]">
              Frequently Asked Questions
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[#0021A5] tracking-tight">
              Pricing, safety, cancellations, payouts &amp; rules
            </h2>
          </div>

          <div className="relative w-full md:w-64 shrink-0">
            <input
              type="text"
              placeholder="Search questions..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-[#0021A5] text-slate-900 placeholder:text-slate-400"
            />
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex items-center gap-1.5 p-1 bg-white border border-slate-200 rounded-xl overflow-x-auto scrollbar-none">
          {CATEGORY_TABS.map((tab) => {
            const isActive = activeCategory === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  audio.playClick();
                  setActiveCategory(tab.id);
                }}
                className={`px-3 py-2 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isActive
                    ? "bg-[#0021A5] text-white"
                    : "text-slate-600 hover:text-[#0021A5] hover:bg-slate-50"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Accordion */}
        <div className="divide-y divide-slate-200 bg-white border border-slate-200 rounded-2xl overflow-hidden">
          {filteredFaqs.length === 0 ? (
            <div className="text-center py-10 space-y-2">
              <HelpCircle className="w-6 h-6 text-slate-400 mx-auto" />
              <p className="text-sm font-semibold text-slate-800">No matching questions</p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setActiveCategory("all");
                }}
                className="text-xs font-bold text-[#0021A5] hover:underline cursor-pointer"
              >
                Show all questions
              </button>
            </div>
          ) : (
            filteredFaqs.map((faq) => {
              const isOpen = openId === faq.id;
              return (
                <div key={faq.id}>
                  <button
                    type="button"
                    onClick={() => toggleAccordion(faq.id)}
                    aria-expanded={isOpen}
                    className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 cursor-pointer hover:bg-slate-50 transition-colors"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <span className="text-[11px] font-bold text-[#0021A5] block">
                        {faq.categoryLabel}
                      </span>
                      <h3 className="text-sm sm:text-base font-bold text-slate-900 leading-snug">
                        {faq.question}
                      </h3>
                    </div>

                    <ChevronDown
                      className={`w-4 h-4 text-slate-500 shrink-0 transition-transform duration-200 ${
                        isOpen ? "rotate-180 text-[#0021A5]" : ""
                      }`}
                    />
                  </button>

                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.2, ease: "easeInOut" }}
                        className="overflow-hidden"
                      >
                        <div className="px-5 pb-5 pt-1 text-sm text-slate-700 leading-relaxed">
                          <p>{faq.answer}</p>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
          <span>
            Questions? WhatsApp{" "}
            <a
              href="https://wa.me/917217813236"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#0021A5] font-bold hover:underline"
            >
              +91 72178 13236
            </a>{" "}
            or email{" "}
            <a
              href="mailto:happyhangouts.life@gmail.com"
              className="text-[#0021A5] font-bold hover:underline"
            >
              happyhangouts.life@gmail.com
            </a>
            .
          </span>
          {onJoinWaitlist && (
            <button
              type="button"
              onClick={() => {
                audio.playClick();
                onJoinWaitlist();
              }}
              className="font-bold text-[#0021A5] hover:underline cursor-pointer"
            >
              Join the waitlist →
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
