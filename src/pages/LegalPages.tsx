import React from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Instagram, MessageCircle } from "lucide-react";
import { SiteFooter, INSTAGRAM_URL, WHATSAPP_URL } from "../components/SiteFooter";

interface LegalSection {
  heading: string;
  body: string;
}

interface LegalPageShellProps {
  title: string;
  subtitle: string;
  sections: LegalSection[];
  extraContent?: React.ReactNode;
}

const LegalPageShell: React.FC<LegalPageShellProps> = ({
  title,
  subtitle,
  sections,
  extraContent,
}) => {
  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900">
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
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

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-10 sm:py-14">
        <div className="rounded-xl border border-[#3BACFD]/40 bg-[#3BACFD]/10 px-4 py-3 mb-6">
          <p className="text-xs font-bold text-[#0021A5]">[TO BE REVIEWED BY LAWYER]</p>
        </div>

        <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#0021A5]">
          {title}
        </h1>
        <p className="mt-2 text-sm sm:text-base text-slate-600 leading-relaxed">{subtitle}</p>

        <div className="mt-8 space-y-6">
          {sections.map((section) => (
            <section
              key={section.heading}
              className="rounded-2xl border border-slate-200 bg-slate-50/50 p-5 sm:p-6"
            >
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
                {section.heading}
              </h2>
              <p className="mt-2 text-sm text-slate-700 leading-relaxed">{section.body}</p>
            </section>
          ))}
        </div>

        {extraContent && <div className="mt-8">{extraContent}</div>}
      </main>

      <SiteFooter variant="dark" />
    </div>
  );
};

export const TermsPage: React.FC = () => (
  <LegalPageShell
    title="Terms of Service"
    subtitle="Draft placeholder terms governing use of Happy Hangouts in Gurugram and Delhi."
    sections={[
      {
        heading: "1. Platform Purpose & Eligibility",
        body: "[TO BE REVIEWED BY LAWYER] Happy Hangouts connects adults (18+) for shared activities in public places in Gurugram and Delhi. It is not a dating or escort service. By creating an account, you confirm you are 18 or older and will comply with these Terms.",
      },
      {
        heading: "2. Bookings & Activity Fees",
        body: "[TO BE REVIEWED BY LAWYER] Bookings are made by the half hour. Fees cover the Hangout Partner's time only. Tickets, food, drinks and court fees are paid separately at the venue.",
      },
      {
        heading: "3. Public Places Only & Account Suspension",
        body: "[TO BE REVIEWED BY LAWYER] All hangouts must take place in public venues. Any request for romantic, sexual, unlawful or off-platform arrangements may result in immediate account removal.",
      },
      {
        heading: "4. Liability & Governing Law",
        body: "[TO BE REVIEWED BY LAWYER] Placeholder clause covering limitation of liability, dispute resolution, indemnity and applicable laws of India.",
      },
    ]}
  />
);

export const PrivacyPolicyPage: React.FC = () => (
  <LegalPageShell
    title="Privacy Policy"
    subtitle="Draft placeholder policy explaining how Happy Hangouts collects and uses your information."
    sections={[
      {
        heading: "1. Information We Collect",
        body: "[TO BE REVIEWED BY LAWYER] We collect account details, contact information (such as WhatsApp number and email), activity preferences, booking history and verification records submitted to verify users and run bookings.",
      },
      {
        heading: "2. How We Use Your Data",
        body: "[TO BE REVIEWED BY LAWYER] We use your details to verify your identity, facilitate booking requests, communicate service updates, respond to safety reports and operate the platform.",
      },
      {
        heading: "3. Profile Photo Visibility",
        body: "[TO BE REVIEWED BY LAWYER] We hide photos so people choose by interest, not looks. Photos are revealed only after a Hangout Partner accepts a booking request.",
      },
      {
        heading: "4. Storage, Retention & Your Rights",
        body: "[TO BE REVIEWED BY LAWYER] Placeholder clause covering data security safeguards, retention periods, deletion requests and contact details for the Grievance Officer.",
      },
    ]}
  />
);

export const CommunityGuidelinesPage: React.FC = () => (
  <LegalPageShell
    title="Community Guidelines"
    subtitle="Standards expected of everyone using Happy Hangouts."
    sections={[
      {
        heading: "1. Shared Activities Only",
        body: "[TO BE REVIEWED BY LAWYER] Happy Hangouts is for shared activities in public places such as badminton, chess, runs, walks, cafés and startup chats. It is not a dating or escort service, and anyone who asks for that is removed.",
      },
      {
        heading: "2. Public Venues Only",
        body: "[TO BE REVIEWED BY LAWYER] Never request or agree to meet at private residences, hotel rooms or secluded locations. Meet only at well-lit public spots.",
      },
      {
        heading: "3. Respect & Consent",
        body: "[TO BE REVIEWED BY LAWYER] Treat every person with respect. Harassment, discrimination, unwanted advances or pressure to extend bookings will not be tolerated.",
      },
      {
        heading: "4. Keep Chats & Payments on Platform",
        body: "[TO BE REVIEWED BY LAWYER] Keep booking coordination and payments on Happy Hangouts so we can review issues and act on reports.",
      },
    ]}
  />
);

export const SafetyPage: React.FC = () => (
  <LegalPageShell
    title="Safety"
    subtitle="How to stay safe when meeting a Hangout Partner in a public place."
    sections={[
      {
        heading: "1. Meet Only in Public Places",
        body: "[TO BE REVIEWED BY LAWYER] Choose busy cafés, parks, sports courts, museums or co-working spaces during appropriate hours. Avoid private or isolated venues.",
      },
      {
        heading: "2. Check In & Tell a Friend",
        body: "[TO BE REVIEWED BY LAWYER] Share your hangout spot, time and activity with a friend or family member before you meet.",
      },
      {
        heading: "3. Leave If Anything Feels Off",
        body: "[TO BE REVIEWED BY LAWYER] You can decline any request or end a hangout at any time if you feel uncomfortable. Report anything that feels off to our team and we will act on it.",
      },
      {
        heading: "4. Emergency Assistance",
        body: "[TO BE REVIEWED BY LAWYER] In an immediate emergency, contact local emergency services (112 in India) right away.",
      },
    ]}
  />
);

export const RefundPolicyPage: React.FC = () => (
  <LegalPageShell
    title="Refund Policy"
    subtitle="Draft placeholder terms for cancellations, declined requests and refunds."
    sections={[
      {
        heading: "1. Declined or Unaccepted Requests",
        body: "[TO BE REVIEWED BY LAWYER] Placeholder terms explaining how amounts are reversed when a Hangout Partner declines a request or does not respond before the slot.",
      },
      {
        heading: "2. Cancellations",
        body: "[TO BE REVIEWED BY LAWYER] Placeholder terms covering cancellation cut-off windows, rescheduling options and any applicable charges.",
      },
      {
        heading: "3. No-Shows & Disputes",
        body: "[TO BE REVIEWED BY LAWYER] Placeholder terms covering no-show verification, safety-related exits and how refunds are reviewed and processed.",
      },
      {
        heading: "4. Refund Timelines",
        body: "[TO BE REVIEWED BY LAWYER] Placeholder terms specifying processing windows back to the original payment method.",
      },
    ]}
  />
);

export const AboutPage: React.FC = () => (
  <LegalPageShell
    title="About Happy Hangouts"
    subtitle="Shared activities in public places across Gurugram and Delhi."
    sections={[
      {
        heading: "Why We Built Happy Hangouts",
        body: "[TO BE REVIEWED BY LAWYER] Akele Kyu? Happy Hangouts Hai Na! We make it easy to find a Hangout Partner for badminton, a café chess game, a morning run, a photo walk or a startup idea chat in public places around Gurugram and Delhi.",
      },
      {
        heading: "What We Are Not",
        body: "[TO BE REVIEWED BY LAWYER] Happy Hangouts is for shared activities in public places. It is not a dating or escort service, and anyone who asks for that is removed.",
      },
      {
        heading: "Onboarding Now",
        body: "[TO BE REVIEWED BY LAWYER] Our first Hangout Partners are joining now. We are verifying partners in Gurugram and Delhi before opening live bookings.",
      },
    ]}
  />
);

export const ContactPage: React.FC = () => (
  <LegalPageShell
    title="Contact"
    subtitle="Reach the Happy Hangouts team or our Grievance Officer."
    sections={[
      {
        heading: "Legal Entity",
        body: "[COMPANY NAME] — [TO BE REVIEWED BY LAWYER]",
      },
      {
        heading: "Registered Address",
        body: "[ADDRESS] — [TO BE REVIEWED BY LAWYER]",
      },
      {
        heading: "Customer Care Email & WhatsApp",
        body: "[CONTACT] — [TO BE REVIEWED BY LAWYER]",
      },
      {
        heading: "Grievance Officer",
        body: "[GRIEVANCE OFFICER] (Name, designation and contact) — [TO BE REVIEWED BY LAWYER]",
      },
    ]}
    extraContent={
      <div className="rounded-2xl border border-[#0021A5]/15 bg-[#0021A5]/[0.03] p-6 flex flex-wrap items-center gap-3">
        <a
          href={WHATSAPP_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0021A5] hover:bg-[#001980] text-white text-sm font-bold transition-colors"
        >
          <MessageCircle className="w-4 h-4" />
          WhatsApp
        </a>
        <a
          href={INSTAGRAM_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#0021A5]/25 bg-white hover:bg-slate-50 text-[#0021A5] text-sm font-bold transition-colors"
        >
          <Instagram className="w-4 h-4" />
          Instagram (@happyhangouts.life)
        </a>
      </div>
    }
  />
);
