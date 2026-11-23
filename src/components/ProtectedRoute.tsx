import React, { useState } from "react";
import { Navigate, useLocation, Link } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  Lock,
  MailCheck,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import { EffectiveRole, useAuth } from "../contexts/AuthContext";
import HappyHangoutsLogo from "./HappyHangoutsLogo";

interface ProtectedRouteProps {
  allowedRoles: EffectiveRole[];
  requireVerifiedEmail?: boolean;
  children: React.ReactNode;
}

export default function ProtectedRoute({
  allowedRoles,
  requireVerifiedEmail = true,
  children,
}: ProtectedRouteProps) {
  const {
    firebaseUser,
    userProfile,
    authReady,
    isEmailVerified,
    isAdmin,
    effectiveRole,
    resendVerificationEmail,
    refreshAuthUser,
    verifyAdminInviteCode,
    logout,
  } = useAuth();
  const location = useLocation();

  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [inviteCode, setInviteCode] = useState("");

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F3F7FF] flex items-center justify-center p-6 text-[#0B1230]">
        <div className="bg-white border border-[#0A2EB8]/15 rounded-2xl px-7 py-6 shadow-sm flex items-center gap-3">
          <div className="w-5 h-5 rounded-full border-2 border-[#0A2EB8] border-t-transparent animate-spin" />
          <span className="text-sm font-semibold">Verifying secure session...</span>
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    const redirectParam = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/auth?redirect=${redirectParam}`} replace />;
  }

  if (requireVerifiedEmail && !isEmailVerified) {
    const handleResend = async () => {
      setBusy(true);
      setNotice(null);
      setError(null);
      try {
        await resendVerificationEmail();
        setNotice(`Verification link sent to ${firebaseUser.email}. Check your inbox and spam folder.`);
      } catch (err: any) {
        setError(err?.message || "Could not resend verification email right now.");
      } finally {
        setBusy(false);
      }
    };

    const handleRefresh = async () => {
      setBusy(true);
      setNotice(null);
      setError(null);
      try {
        const res = await refreshAuthUser();
        if (!res.emailVerified) {
          setError("Your email is not verified yet. Please click the verification link in your inbox first.");
        }
      } catch (err: any) {
        setError(err?.message || "Could not refresh account status.");
      } finally {
        setBusy(false);
      }
    };

    return (
      <div className="min-h-screen bg-[#F3F7FF] flex items-center justify-center p-4 sm:p-6 text-[#0B1230]">
        <div className="max-w-md w-full bg-white border border-[#0A2EB8]/15 rounded-3xl p-7 shadow-xl space-y-5">
          <div className="flex items-center justify-between">
            <HappyHangoutsLogo variant="header" />
            <Link
              to="/"
              className="text-xs font-semibold text-[#0A2EB8] hover:underline inline-flex items-center gap-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Home
            </Link>
          </div>

          <div className="w-12 h-12 rounded-2xl bg-[#0A2EB8]/10 text-[#0A2EB8] flex items-center justify-center">
            <MailCheck className="w-6 h-6" />
          </div>

          <div className="space-y-1.5">
            <h1 className="font-display text-2xl font-bold text-[#0B1230]">
              Verify your email to continue
            </h1>
            <p className="text-sm text-[#475569] leading-relaxed">
              We sent a verification email to{" "}
              <strong className="text-[#0B1230]">{firebaseUser.email}</strong>. Verify your email address to unlock your Happy Hangouts workspace.
            </p>
          </div>

          {notice && (
            <div className="p-3 rounded-xl bg-[#19C37D]/15 border border-[#19C37D] text-xs font-semibold text-[#0B1230] flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#19C37D] shrink-0 mt-0.5" />
              <span>{notice}</span>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-xs font-semibold text-amber-950 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="space-y-2.5">
            <button
              type="button"
              disabled={busy}
              onClick={handleRefresh}
              className="w-full py-3 px-5 rounded-full bg-[#FFC83D] hover:bg-[#f5bc2c] text-[#0B1230] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${busy ? "animate-spin" : ""}`} />
              <span>I&apos;ve Verified My Email</span>
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={handleResend}
              className="w-full py-2.5 px-5 rounded-full border border-[#0A2EB8]/25 text-[#0A2EB8] font-semibold text-xs hover:bg-[#F3F7FF] cursor-pointer"
            >
              Resend Verification Email
            </button>

            <button
              type="button"
              onClick={() => logout()}
              className="w-full py-2 text-xs font-semibold text-[#475569] hover:text-rose-700 cursor-pointer"
            >
              Sign out &amp; switch account
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (userProfile?.suspended && !isAdmin) {
    return (
      <div className="min-h-screen bg-[#F3F7FF] flex items-center justify-center p-4 text-[#0B1230]">
        <div className="max-w-md w-full bg-white border border-rose-200 rounded-3xl p-7 shadow-xl text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h1 className="font-display text-xl font-bold">Account Suspended</h1>
          <p className="text-sm text-[#475569]">
            Your account access has been paused by Trust &amp; Safety. Contact{" "}
            <a href="mailto:happyhangouts.life@gmail.com" className="text-[#0A2EB8] font-semibold underline">
              happyhangouts.life@gmail.com
            </a>{" "}
            for support.
          </p>
          <button
            type="button"
            onClick={() => logout()}
            className="btn outline w-full"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  // Admin route allows either verified isAdmin OR invite-code verification
  if (allowedRoles.includes("admin") && !allowedRoles.includes("seeker") && !allowedRoles.includes("partner") && !isAdmin) {
    const handleVerifyInvite = async (e: React.FormEvent) => {
      e.preventDefault();
      setBusy(true);
      setError(null);
      try {
        await verifyAdminInviteCode(inviteCode);
      } catch (err: any) {
        setError(err?.message || "Invalid invitation code.");
      } finally {
        setBusy(false);
      }
    };

    return (
      <div className="min-h-screen bg-[#F3F7FF] flex items-center justify-center p-4 sm:p-6 text-[#0B1230]">
        <div className="max-w-md w-full bg-white border border-[#0A2EB8]/15 rounded-3xl p-7 shadow-xl space-y-5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#0A2EB8]">
              <Lock className="w-3.5 h-3.5" />
              Invitation-Only Admin
            </span>
            <Link to="/" className="text-xs font-semibold text-[#0A2EB8] hover:underline">
              Back to Home
            </Link>
          </div>

          <div className="space-y-1.5">
            <h1 className="font-display text-2xl font-bold text-[#0B1230]">
              Admin Access Restricted
            </h1>
            <p className="text-sm text-[#475569] leading-relaxed">
              Signed in as <strong className="text-[#0B1230]">{firebaseUser.email}</strong>. Public registration cannot grant Admin access. Enter a server-issued Admin invitation code if you were invited.
            </p>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-xs font-semibold text-amber-950 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleVerifyInvite} className="space-y-3">
            <label className="block">
              <span className="text-xs font-semibold text-[#0B1230] block mb-1">
                Admin Invitation Code
              </span>
              <input
                type="password"
                required
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value)}
                placeholder="Enter invite code"
                className="w-full"
              />
            </label>
            <button
              type="submit"
              disabled={busy}
              className="w-full py-3 px-5 rounded-full bg-[#011C92] hover:bg-[#0A2EB8] text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <KeyRound className="w-4 h-4 text-[#FFC83D]" />
              <span>{busy ? "Verifying..." : "Verify Admin Invitation"}</span>
            </button>
          </form>

          <div className="pt-2 border-t border-[#0B1230]/10 flex items-center justify-between text-xs">
            <Link to="/seeker" className="font-semibold text-[#0A2EB8] hover:underline">
              Go to Seeker Workspace
            </Link>
            <button
              type="button"
              onClick={() => logout()}
              className="font-semibold text-[#475569] hover:text-rose-700 cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  const userHasAccess = allowedRoles.includes(effectiveRole) || (isAdmin && allowedRoles.includes("admin"));
  if (!userHasAccess) {
    return (
      <div className="min-h-screen bg-[#F3F7FF] flex items-center justify-center p-4 sm:p-6 text-[#0B1230]">
        <div className="max-w-md w-full bg-white border border-[#0A2EB8]/15 rounded-3xl p-7 shadow-xl text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#0A2EB8]/10 text-[#0A2EB8] flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="font-display text-2xl font-bold">Role Access Required</h1>
          <p className="text-sm text-[#475569] leading-relaxed">
            Your account is currently registered as <strong className="text-[#0B1230] capitalize">{effectiveRole}</strong>. Complete your Hangout Partner application or switch to your authorized workspace.
          </p>
          <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
            <Link
              to="/auth?tab=signup&role=partner"
              className="flex-1 py-2.5 px-4 rounded-full bg-[#FFC83D] text-[#0B1230] font-bold text-xs text-center"
            >
              Apply as Partner
            </Link>
            <Link
              to="/seeker"
              className="flex-1 py-2.5 px-4 rounded-full border border-[#0A2EB8]/20 text-[#0A2EB8] font-bold text-xs text-center"
            >
              Open Seeker Workspace
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
