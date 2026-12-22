import React from "react";
import { Link } from "react-router-dom";
import { MessageCircle, Instagram } from "lucide-react";

export const WHATSAPP_URL = "https://wa.me/917217813236";
export const INSTAGRAM_URL = "https://instagram.com/happyhangouts.life";

const LEGAL_LINKS = [
  { to: "/about", label: "About" },
  { to: "/contact", label: "Contact" },
  { to: "/terms", label: "Terms" },
  { to: "/privacy", label: "Privacy Policy" },
  { to: "/community-guidelines", label: "Community Guidelines" },
  { to: "/safety", label: "Safety" },
  { to: "/safe-check-in", label: "Safe check-in" },
  { to: "/refund-policy", label: "Refund Policy" },
];

interface SiteFooterProps {
  /** Adds extra bottom padding on mobile when a fixed bottom navigation bar is visible. */
  padBottomForMobileNav?: boolean;
  /** Optional dark navy or clean light surface variant matching surrounding layout. */
  variant?: "dark" | "light";
  className?: string;
}

export const SiteFooter: React.FC<SiteFooterProps> = ({
  padBottomForMobileNav = false,
  variant = "dark",
  className = "",
}) => {
  const isDark = variant === "dark";

  return (
    <footer
      className={[
        "w-full border-t",
        isDark
          ? "bg-[#0021A5] border-white/15 text-white"
          : "bg-white border-slate-200 text-slate-900",
        padBottomForMobileNav ? "pb-[88px] md:pb-8" : "pb-8",
        className,
      ].join(" ")}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8">
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-6">
          <div className="space-y-2.5 max-w-sm">
            <Link to="/" className="inline-flex items-center gap-2.5">
              <img
                src="/assets/aistudio/Happy_Hangouts_Logo_1d102f6e.jpg"
                alt="Happy Hangouts — Akele Kyu? Happy Hangouts Hai Na!"
                className="w-9 h-9 rounded-lg object-cover border border-white/20 bg-white"
              />
              <div>
                <p
                  className={[
                    "text-base font-extrabold tracking-tight leading-none",
                    isDark ? "text-white" : "text-[#0021A5]",
                  ].join(" ")}
                >
                  Happy Hangouts
                </p>
                <p
                  className={[
                    "text-[11px] font-medium mt-0.5",
                    isDark ? "text-[#A7D8FF]" : "text-slate-500",
                  ].join(" ")}
                >
                  Gurugram and Delhi · Public places only
                </p>
              </div>
            </Link>
            <p
              className={[
                "text-xs leading-relaxed",
                isDark ? "text-blue-100/85" : "text-slate-600",
              ].join(" ")}
            >
              Shared activities in public places. Not a dating or escort service.
            </p>
          </div>

          <nav
            aria-label="Footer navigation"
            className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-x-6 gap-y-2.5 text-xs font-semibold"
          >
            {LEGAL_LINKS.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                className={[
                  "transition-colors whitespace-nowrap",
                  isDark
                    ? "text-blue-100 hover:text-[#3BACFD]"
                    : "text-slate-700 hover:text-[#0021A5]",
                ].join(" ")}
              >
                {link.label}
              </Link>
            ))}
            <Link
              to="/become-a-partner"
              className={[
                "transition-colors whitespace-nowrap",
                isDark
                  ? "text-blue-100 hover:text-[#3BACFD]"
                  : "text-slate-700 hover:text-[#0021A5]",
              ].join(" ")}
            >
              Become a Partner
            </Link>
          </nav>

          <div className="flex flex-wrap items-center gap-2.5">
            <a
              href={WHATSAPP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className={[
                "inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold transition-colors border",
                isDark
                  ? "bg-white/10 hover:bg-white/20 text-white border-white/20"
                  : "bg-[#0021A5]/5 hover:bg-[#0021A5]/10 text-[#0021A5] border-[#0021A5]/20",
              ].join(" ")}
            >
              <MessageCircle className="w-3.5 h-3.5" />
              WhatsApp
            </a>
            <a
              href={INSTAGRAM_URL}
              target="_blank"
              rel="noopener noreferrer"
              className={[
                "inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold transition-colors border",
                isDark
                  ? "bg-white/10 hover:bg-white/20 text-white border-white/20"
                  : "bg-[#0021A5]/5 hover:bg-[#0021A5]/10 text-[#0021A5] border-[#0021A5]/20",
              ].join(" ")}
            >
              <Instagram className="w-3.5 h-3.5" />
              Instagram
            </a>
          </div>
        </div>

        <div
          className={[
            "mt-6 pt-4 border-t flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-[11px]",
            isDark
              ? "border-white/15 text-blue-100/75"
              : "border-slate-200 text-slate-500",
          ].join(" ")}
        >
          <p>© {new Date().getFullYear()} Happy Hangouts · Akele Kyu? Happy Hangouts Hai Na!</p>
          <p>happyhangouts.life</p>
        </div>
      </div>
    </footer>
  );
};
