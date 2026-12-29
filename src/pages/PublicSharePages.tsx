import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, Link2, Loader2, MapPin, ShieldCheck, Sparkles } from "lucide-react";
import { collection, doc, getDoc, getDocs, query, where } from "firebase/firestore";
import { db } from "../lib/firebase";
import { PartnerProfileRecord } from "../lib/partners";
import { FEATURED_PROFILES, findFeaturedProfileById } from "../data/featuredProfiles";
import { getExperiencePhoto, getExperiencePhotoAlt } from "../utils/experiencePhotos";
import { SiteFooter } from "../components/SiteFooter";
import { WaitlistModal } from "../components/WaitlistModal";

export interface PublicActivityDefinition {
  slug: string;
  label: string;
  tagline: string;
  description: string;
  sampleSpots: string[];
  exampleRatePer30m: number;
}

export const PUBLIC_ACTIVITIES: PublicActivityDefinition[] = [
  {
    slug: "running",
    label: "Morning Run",
    tagline: "Easy-pace or tempo runs at public parks and tracks",
    description:
      "Meet a Hangout Partner for a morning or evening run in Gurugram or Delhi. Public parks and running tracks only.",
    sampleSpots: ["Lodhi Garden, Delhi", "Aravalli Biodiversity Park, Gurugram"],
    exampleRatePer30m: 199,
  },
  {
    slug: "rackets",
    label: "Badminton & Pickleball",
    tagline: "Doubles or singles rallies at public courts",
    description:
      "Find a Hangout Partner for badminton or pickleball. Court booking fees are paid separately.",
    sampleSpots: ["Siri Fort Sports Complex, Delhi", "Sector 29 Courts, Gurugram"],
    exampleRatePer30m: 249,
  },
  {
    slug: "hike",
    label: "Park Walk & Trail",
    tagline: "Weekend trail walks and outdoor resets",
    description:
      "Guided walks and relaxed outdoor trails across public green spaces in Gurugram and Delhi.",
    sampleSpots: ["Sanjay Van, Delhi", "Aravalli Ridge, Gurugram"],
    exampleRatePer30m: 249,
  },
  {
    slug: "games_cafe",
    label: "Café Chess & Board Games",
    tagline: "Friendly chess or board-game sessions at public cafés",
    description:
      "Grab a coffee and play chess or board games with a Hangout Partner. Food and drinks are paid separately.",
    sampleSpots: ["Khan Market, Delhi", "CyberHub, Gurugram"],
    exampleRatePer30m: 199,
  },
  {
    slug: "photowalk",
    label: "Photo Walk",
    tagline: "Street photography and golden-hour walks",
    description:
      "Explore public neighbourhoods in Gurugram and Delhi with a camera or phone alongside a Hangout Partner.",
    sampleSpots: ["Humayun's Tomb area, Delhi", "Galleria Market, Gurugram"],
    exampleRatePer30m: 249,
  },
  {
    slug: "founder_jam",
    label: "Startup & Idea Jam",
    tagline: "Brainstorming and peer feedback at public cafés",
    description:
      "Talk through ideas, decks, or side projects in a focused café session. Food and drinks are paid separately.",
    sampleSpots: ["Connaught Place, Delhi", "CyberHub, Gurugram"],
    exampleRatePer30m: 299,
  },
];

function useCopyCurrentUrl() {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };
  return { copied, copy };
}

export const ActivityDetailPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const [waitlistOpen, setWaitlistOpen] = useState(false);
  const [matchingPartners, setMatchingPartners] = useState<PartnerProfileRecord[]>([]);
  const { copied, copy } = useCopyCurrentUrl();
  const activity = PUBLIC_ACTIVITIES.find((a) => a.slug === slug);

  useEffect(() => {
    if (activity) {
      document.title = `${activity.label} in Gurugram and Delhi — Happy Hangouts`;
    }
  }, [activity]);

  useEffect(() => {
    let active = true;
    if (!slug) {
      setMatchingPartners([]);
      return;
    }
    const fallbackMatches = FEATURED_PROFILES.filter(
      (p) => p.isActive && p.verificationStatus === "approved" && p.categoryIds.includes(slug)
    );
    setMatchingPartners(fallbackMatches);

    const q = query(
      collection(db, "partner_profiles"),
      where("verificationStatus", "==", "approved"),
      where("isActive", "==", true)
    );
    getDocs(q)
      .then((snap) => {
        if (!active) return;
        const liveMatches = snap.docs
          .map((d) => ({ ...(d.data() as PartnerProfileRecord), partnerId: d.id }))
          .filter((p) => Array.isArray(p.categoryIds) && p.categoryIds.includes(slug));
        const liveIds = new Set(liveMatches.map((p) => p.partnerId));
        setMatchingPartners([
          ...liveMatches,
          ...fallbackMatches.filter((fp) => !liveIds.has(fp.partnerId)),
        ]);
      })
      .catch(() => {
        // Keep featured fallback matches
      });

    return () => {
      active = false;
    };
  }, [slug]);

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
            <span className="font-display text-base font-extrabold text-white">Happy Hangouts</span>
          </Link>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={copy}
              className="h-9 px-3 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>{copied ? "Copied link" : "Share"}</span>
            </button>
            <Link
              to="/seeker"
              className="inline-flex items-center gap-1 text-xs font-bold text-white/90 hover:text-[#3BACFD]"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Explore
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-4xl mx-auto w-full px-4 sm:px-6 py-10 sm:py-14 space-y-8">
        {!activity ? (
          <div className="rounded-3xl border border-slate-200 p-8 text-center space-y-4">
            <h1 className="font-display text-2xl font-extrabold text-[#0021A5]">
              Activity not found
            </h1>
            <p className="text-sm text-slate-600">
              Explore our current activity categories in Gurugram and Delhi.
            </p>
            <Link
              to="/seeker"
              className="inline-flex items-center gap-1.5 min-h-[42px] px-5 rounded-full bg-[#3BACFD] text-[#0021A5] text-xs font-extrabold"
            >
              Back to Explore
            </Link>
          </div>
        ) : (
          <>
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-[#0021A5]">
                  Example · Gurugram and Delhi
                </span>
              </div>
              <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-[#0021A5] tracking-tight">
                {activity.label}
              </h1>
              <p className="text-sm sm:text-base text-slate-700 leading-relaxed max-w-2xl">
                {activity.description}
              </p>
            </div>

            <div className="rounded-3xl overflow-hidden border border-slate-200 aspect-[16/9] sm:aspect-[21/9] bg-slate-100">
              <img
                src={getExperiencePhoto(activity.label, activity.slug)}
                alt={getExperiencePhotoAlt(activity.label)}
                className="w-full h-full object-cover"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-5 space-y-2">
                <p className="text-xs font-extrabold uppercase tracking-wider text-[#0021A5]">
                  Example pricing
                </p>
                <p className="font-display text-2xl font-extrabold text-slate-900 tabular-nums">
                  ₹{activity.exampleRatePer30m} / 30 min
                </p>
                <p className="text-xs text-slate-600">
                  One rate per 30 minutes · Partner keeps 100% · +10% platform fee &amp; 18% GST on fee added at checkout.
                </p>
                <p className="text-xs text-slate-600">
                  Partner&apos;s time only. Tickets, food and court fees are paid separately.
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-2">
                <p className="text-xs font-extrabold uppercase tracking-wider text-[#0021A5]">
                  Public areas
                </p>
                <ul className="space-y-1.5 text-sm text-slate-700">
                  {activity.sampleSpots.map((spot) => (
                    <li key={spot} className="flex items-center gap-2">
                      <MapPin className="w-3.5 h-3.5 text-[#0021A5] shrink-0" />
                      <span>{spot}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {matchingPartners.length > 0 && (
              <section className="space-y-3">
                <p className="text-xs font-extrabold uppercase tracking-wider text-[#0021A5]">
                  Available Hangout Partners
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {matchingPartners.map((partner) => (
                    <Link
                      key={partner.partnerId}
                      to={`/partners/${encodeURIComponent(partner.partnerId)}`}
                      className="rounded-2xl border border-[#0021A5]/15 bg-white hover:border-[#0021A5] p-5 space-y-2.5 transition-colors block"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h2 className="font-display text-lg font-extrabold text-[#0021A5]">
                            {partner.displayName}
                          </h2>
                          <p className="text-xs text-slate-600">
                            {partner.city} · {partner.hubs.slice(0, 2).join(", ")}
                          </p>
                        </div>
                        <span className="font-display text-sm font-extrabold text-slate-900 tabular-nums shrink-0">
                          ₹{partner.pricing30mInr} / 30 min
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 flex items-center gap-1.5">
                        <ShieldCheck className="w-3.5 h-3.5 text-[#0021A5] shrink-0" />
                        <span>Photo hidden until accepted</span>
                      </p>
                      <span className="inline-flex items-center gap-1 text-xs font-extrabold text-[#0021A5]">
                        <span>View profile</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </Link>
                  ))}
                </div>
              </section>
            )}

            <div className="rounded-3xl bg-[#0021A5] text-white p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <h2 className="font-display text-xl font-extrabold">
                  Our first Hangout Partners are joining now
                </h2>
                <p className="text-xs sm:text-sm text-blue-100">
                  Join the waitlist and we&apos;ll WhatsApp you when a matching partner is live.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setWaitlistOpen(true)}
                className="min-h-[44px] px-6 rounded-full bg-[#3BACFD] hover:bg-[#2998ea] text-[#0021A5] text-sm font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
              >
                <span>Join the waitlist</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </>
        )}
      </main>

      <WaitlistModal
        isOpen={waitlistOpen}
        onClose={() => setWaitlistOpen(false)}
        defaultCity="Gurugram"
      />
      <SiteFooter variant="dark" />
    </div>
  );
};

export const PartnerPublicProfilePage: React.FC = () => {
  const { partnerId } = useParams<{ partnerId: string }>();
  const [loading, setLoading] = useState(true);
  const [partner, setPartner] = useState<PartnerProfileRecord | null>(null);
  const [waitlistOpen, setWaitlistOpen] = useState(false);
  const { copied, copy } = useCopyCurrentUrl();

  useEffect(() => {
    let active = true;
    setLoading(true);
    setPartner(null);
    if (!partnerId) {
      setLoading(false);
      return;
    }
    const normalizedId = partnerId.trim().toLowerCase().replace(/-/g, "_");
    getDoc(doc(db, "partner_profiles", normalizedId))
      .then((snap) => {
        if (!active) return;
        if (snap.exists()) {
          const data = snap.data() as PartnerProfileRecord;
          if (data.verificationStatus === "approved" && data.isActive) {
            setPartner({ ...data, partnerId: snap.id });
            return;
          }
        }
        const featured = findFeaturedProfileById(partnerId);
        if (featured) setPartner(featured);
      })
      .catch(() => {
        if (!active) return;
        const featured = findFeaturedProfileById(partnerId);
        setPartner(featured);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [partnerId]);

  useEffect(() => {
    if (partner) {
      document.title = `${partner.displayName} — Hangout Partner · Happy Hangouts`;
    }
  }, [partner]);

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
            <span className="font-display text-base font-extrabold text-white">Happy Hangouts</span>
          </Link>
          <button
            type="button"
            onClick={copy}
            className="h-9 px-3 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>{copied ? "Copied link" : "Share"}</span>
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-4xl mx-auto w-full px-4 sm:px-6 py-10 sm:py-14">
        {loading ? (
          <div className="rounded-3xl border border-slate-200 p-12 text-center space-y-3">
            <Loader2 className="w-6 h-6 animate-spin text-[#0021A5] mx-auto" />
            <p className="text-sm font-semibold text-slate-700">Loading Hangout Partner profile...</p>
          </div>
        ) : !partner ? (
          <div className="rounded-3xl border border-slate-200 p-8 sm:p-12 text-center space-y-4">
            <div className="mx-auto w-12 h-12 rounded-2xl bg-[#3BACFD]/15 text-[#0021A5] flex items-center justify-center">
              <Sparkles className="w-6 h-6" />
            </div>
            <h1 className="font-display text-2xl font-extrabold text-[#0021A5]">
              Our first Hangout Partners are joining now
            </h1>
            <p className="text-sm text-slate-600 max-w-md mx-auto">
              This profile is not live yet. We&apos;re verifying partners in Gurugram and Delhi this
              month.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => setWaitlistOpen(true)}
                className="min-h-[42px] px-6 rounded-full bg-[#3BACFD] hover:bg-[#2998ea] text-[#0021A5] text-xs font-extrabold cursor-pointer"
              >
                Join the waitlist
              </button>
              <Link
                to="/seeker"
                className="min-h-[42px] px-5 rounded-full border border-slate-300 text-slate-700 text-xs font-bold inline-flex items-center"
              >
                Back to Explore
              </Link>
            </div>
          </div>
        ) : (
          <div className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 space-y-6">
            <div className="space-y-1.5">
              <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-[#0021A5]">
                {partner.city} · Hangout Partner
              </p>
              <h1 className="font-display text-3xl font-extrabold text-[#0021A5]">
                {partner.displayName}
              </h1>
              <p className="text-xs text-slate-600 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#0021A5] shrink-0" />
                <span>
                  We hide photos so people choose by interest, not looks. You&apos;ll see it once
                  your request is accepted.
                </span>
              </p>
            </div>

            {partner.bio && <p className="text-sm text-slate-700 leading-relaxed">{partner.bio}</p>}

            {partner.activities.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-extrabold uppercase tracking-wider text-[#0021A5]">
                  Interests &amp; Hangouts
                </p>
                <div className="flex flex-wrap gap-2">
                  {partner.activities.map((item) => (
                    <span
                      key={item}
                      className="px-3.5 py-1.5 rounded-full bg-[#3BACFD]/15 text-[#0021A5] text-xs font-bold"
                    >
                      {item}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {partner.hubs.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-extrabold uppercase tracking-wider text-[#0021A5]">
                  Public Meetup Areas
                </p>
                <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-slate-700">
                  {partner.hubs.map((hub) => (
                    <li key={hub} className="inline-flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[#0021A5] shrink-0" />
                      <span>{hub}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="rounded-2xl bg-[#0021A5]/[0.04] border border-[#0021A5]/15 p-5 space-y-1">
              <p className="font-display text-2xl font-extrabold text-[#0021A5] tabular-nums">
                ₹{partner.pricing30mInr || 199} / 30 min
              </p>
              <p className="text-xs text-slate-600">
                One rate per 30 min · Partner keeps 100% · +10% platform fee &amp; 18% GST on fee added at checkout.
                Partner&apos;s time only. Tickets, food and court fees are paid separately.
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <Link
                to="/seeker"
                className="min-h-[44px] px-6 rounded-full bg-[#3BACFD] hover:bg-[#2998ea] text-[#0021A5] text-sm font-extrabold inline-flex items-center gap-1.5"
              >
                <span>Find a Hangout Partner</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/safe-check-in"
                className="min-h-[44px] px-5 rounded-full border border-slate-300 text-slate-700 text-xs font-bold inline-flex items-center"
              >
                How Safe check-in works
              </Link>
            </div>
          </div>
        )}
      </main>

      <WaitlistModal
        isOpen={waitlistOpen}
        onClose={() => setWaitlistOpen(false)}
        defaultCity="Gurugram"
      />
      <SiteFooter variant="dark" />
    </div>
  );
};
