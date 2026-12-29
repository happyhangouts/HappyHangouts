import React, { useEffect, useState } from "react";
import { motion } from "motion/react";
import {
  AlertCircle,
  CreditCard,
  Key,
  Lock,
  ShieldCheck,
  Smartphone,
  X,
} from "lucide-react";
import { BookingRequestRecord } from "../lib/marketplace";
import {
  PaymentGatewayConfig,
  createServerPaymentOrder,
  fetchPaymentGatewayConfig,
  verifyAndConfirmBookingPayment,
} from "../lib/payments";
import { UserProfile } from "../contexts/AuthContext";
import { computePlatformFeeBreakdown, normalizeDocId } from "../lib/firebase";
import { audio } from "../utils/audio";

interface PaymentCheckoutModalProps {
  request: BookingRequestRecord | null;
  partnerName: string;
  seekerProfile: UserProfile | null;
  onClose: () => void;
  onConfirmed: (result: {
    bookingId: string;
    paymentId: string;
    happyKeyPin: string;
  }) => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on: (event: string, cb: (res: unknown) => void) => void;
    };
  }
}

async function loadRazorpayScript(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  if (window.Razorpay) return true;
  return new Promise((resolve) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export default function PaymentCheckoutModal({
  request,
  partnerName,
  seekerProfile,
  onClose,
  onConfirmed,
}: PaymentCheckoutModalProps) {
  const [config, setConfig] = useState<PaymentGatewayConfig | null>(null);
  const [method, setMethod] = useState<"upi" | "card">("upi");
  const [upiHandle, setUpiHandle] = useState("");
  const [processing, setProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmedResult, setConfirmedResult] = useState<{
    bookingId: string;
    paymentId: string;
    happyKeyPin: string;
  } | null>(null);

  useEffect(() => {
    if (!request) return;
    setErrorMsg(null);
    setConfirmedResult(null);
    fetchPaymentGatewayConfig()
      .then(setConfig)
      .catch(() =>
        setConfig({
          gatewayMode: "server_verified",
          currency: "INR",
          instantCheckoutEnabled: true,
        })
      );
  }, [request]);

  if (!request || !seekerProfile) return null;

  const finalDate = request.proposedAltDate || request.requestedDate;
  const finalTime = request.proposedAltTime || request.requestedStartTime;
  const finalLocation = request.proposedAltLocation || request.location;
  const finalPrice = request.proposedAltPriceInr ?? request.proposedPriceInr;
  const feeSplit = computePlatformFeeBreakdown(finalPrice);

  const handlePayNow = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (
      config?.gatewayMode === "server_verified" &&
      method === "upi" &&
      upiHandle.trim().length > 0 &&
      !upiHandle.includes("@")
    ) {
      setErrorMsg("Enter a valid UPI ID (e.g. name@okaxis) or leave blank for instant UPI verification.");
      return;
    }

    setProcessing(true);
    audio.playClick();

    const bookingId = normalizeDocId(
      `bk_${Date.now()}_${Math.floor(100 + Math.random() * 899)}`
    );

    try {
      const order = await createServerPaymentOrder({
        requestId: request.requestId,
        bookingId,
        partnerUid: request.partnerUid,
        partnerId: request.partnerId,
        amountInr: finalPrice,
        durationMinutes: request.durationMinutes,
      });

      if (order.mode === "razorpay_live" && order.razorpayKeyId) {
        const sdkLoaded = await loadRazorpayScript();
        if (!sdkLoaded || !window.Razorpay) {
          throw new Error("Could not load Razorpay checkout SDK.");
        }

        await new Promise<void>((resolve, reject) => {
          const rzp = new window.Razorpay!({
            key: order.razorpayKeyId,
            amount: order.amountInr * 100,
            currency: "INR",
            name: "Happy Hangouts",
            description: request.activityTitle,
            order_id: order.gatewayOrderId,
            prefill: {
              name: seekerProfile.name,
              email: seekerProfile.email,
              contact: seekerProfile.phone,
            },
            theme: { color: "#0A2EB8" },
            handler: async (resp: {
              razorpay_payment_id: string;
              razorpay_order_id: string;
              razorpay_signature: string;
            }) => {
              try {
                const confirmed = await verifyAndConfirmBookingPayment({
                  request,
                  bookingId,
                  partnerName,
                  seekerProfile,
                  gatewayOrderId: resp.razorpay_order_id,
                  orderNonce: order.orderNonce,
                  amountInr: order.amountInr,
                  gatewayPaymentId: resp.razorpay_payment_id,
                  razorpaySignature: resp.razorpay_signature,
                });
                setConfirmedResult(confirmed);
                audio.playSuccess();
                onConfirmed(confirmed);
                resolve();
              } catch (err) {
                reject(err);
              }
            },
            modal: {
              ondismiss: () => reject(new Error("Payment window was dismissed.")),
            },
          });
          rzp.on("payment.failed", (resp: any) => {
            reject(
              new Error(
                resp?.error?.description || "Payment failed at Razorpay gateway."
              )
            );
          });
          rzp.open();
        });
      } else {
        // Server-verified encrypted checkout confirmation
        const confirmed = await verifyAndConfirmBookingPayment({
          request,
          bookingId,
          partnerName,
          seekerProfile,
          gatewayOrderId: order.gatewayOrderId,
          orderNonce: order.orderNonce,
          amountInr: order.amountInr,
          paymentMethod: method,
        });
        setConfirmedResult(confirmed);
        audio.playSuccess();
        onConfirmed(confirmed);
      }
    } catch (err: any) {
      setErrorMsg(
        err?.message || "Payment verification failed. Your card/UPI was not charged."
      );
    } finally {
      setProcessing(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      className="fixed inset-0 z-50 bg-[#0B1230]/65 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 16, filter: "blur(6px)" }}
        animate={{ opacity: 1, scale: 1, y: 0, filter: "blur(0px)" }}
        transition={{ type: "spring", stiffness: 360, damping: 28 }}
        className="hh-holo-beam bg-white rounded-3xl max-w-md w-full shadow-[0_28px_80px_-20px_rgba(1,28,146,0.55)] overflow-hidden text-[#0B1230] my-auto"
      >
        <div className="hh-dark-grid text-white px-5 py-4 flex items-center justify-between border-b border-white/10">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#FFC83D] block">
              Server-Verified Checkout
            </span>
            <h3 className="font-display text-lg font-extrabold tracking-tight">
              Confirm &amp; Pay for Hangout
            </h3>
          </div>
          <motion.button
            type="button"
            whileHover={{ scale: 1.06 }}
            whileTap={{ scale: 0.92 }}
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </motion.button>
        </div>

        <div className="p-5 space-y-4">
          {confirmedResult ? (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28 }}
              className="space-y-4 text-center py-2"
            >
              <div className="relative w-12 h-12 rounded-2xl bg-[#19C37D]/20 text-[#19C37D] flex items-center justify-center mx-auto">
                <motion.span
                  initial={{ scale: 0.8, opacity: 0.8 }}
                  animate={{ scale: 1.75, opacity: 0 }}
                  transition={{ duration: 0.9, ease: "easeOut" }}
                  className="absolute inset-0 rounded-2xl border-2 border-[#19C37D]/60 pointer-events-none"
                />
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="w-6 h-6"
                  aria-hidden="true"
                >
                  <motion.path
                    d="M5 13l4 4L19 7"
                    initial={{ pathLength: 0, opacity: 0 }}
                    animate={{ pathLength: 1, opacity: 1 }}
                    transition={{ duration: 0.45, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
                  />
                </svg>
              </div>
              <div className="space-y-1">
                <h4 className="font-display text-xl font-bold text-[#0B1230]">
                  Booking Confirmed!
                </h4>
                <p className="text-xs text-[#475569]">
                  Payment verified and your availability slot is locked with{" "}
                  <strong>{partnerName}</strong>.
                </p>
              </div>
              <div className="bg-[#F3F7FF] border border-[#0A2EB8]/20 rounded-2xl p-4 space-y-1.5">
                <span className="text-[11px] font-bold uppercase text-[#0A2EB8] block">
                  Your Happy Key Check-In PIN
                </span>
                <p className="font-mono text-2xl font-extrabold text-[#0B1230] inline-flex items-center gap-2">
                  <Key className="w-5 h-5 text-[#0A2EB8]" />
                  {confirmedResult.happyKeyPin}
                </p>
                <p className="text-[11px] text-[#475569]">
                  Share this PIN only when you meet at {finalLocation}.
                </p>
              </div>
              <motion.button
                type="button"
                whileHover={{ scale: 1.015 }}
                whileTap={{ scale: 0.97 }}
                onClick={onClose}
                className="btn w-full text-xs"
              >
                Done · View Confirmed Booking
              </motion.button>
            </motion.div>
          ) : (
            <form onSubmit={handlePayNow} className="space-y-4">
              <div className="bg-[#F3F7FF] border border-[#0A2EB8]/15 rounded-2xl p-4 space-y-2 text-xs">
                <p className="font-display text-base font-bold text-[#0B1230]">
                  {request.activityTitle}
                </p>
                <p className="text-[#475569]">
                  Host: <strong className="text-[#0B1230]">{partnerName}</strong> ·{" "}
                  {request.durationMinutes} min
                </p>
                <p className="text-[#475569]">
                  {finalDate} at {finalTime} IST · {finalLocation}
                </p>
                <div className="pt-2 border-t border-[#0A2EB8]/15 space-y-1.5 tabular-nums">
                  <div className="flex items-center justify-between text-[#475569]">
                    <span>Hangout Partner&apos;s Time (100% to partner)</span>
                    <span className="font-semibold text-[#0B1230]">₹{feeSplit.partnerPayoutInr}</span>
                  </div>
                  <div className="flex items-center justify-between text-[#475569]">
                    <span>Platform Fee (10%)</span>
                    <span className="font-semibold text-[#0B1230]">₹{feeSplit.platformFeeBaseInr}</span>
                  </div>
                  <div className="flex items-center justify-between text-[#475569]">
                    <span>GST on Platform Fee (18%)</span>
                    <span className="font-semibold text-[#0B1230]">₹{feeSplit.gstOnPlatformFeeInr}</span>
                  </div>
                  <div className="flex items-center justify-between pt-1.5 border-t border-[#0A2EB8]/15">
                    <span className="font-bold text-[#0B1230]">Total Payable</span>
                    <span className="font-display text-xl font-extrabold text-[#0A2EB8]">
                      ₹{feeSplit.totalPayableInr}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#475569]">
                    Partner&apos;s time only. Tickets, food and court fees are paid separately.
                  </p>
                </div>
              </div>

              {config?.gatewayMode !== "razorpay" && (
                <div className="space-y-2.5">
                  <span className="text-xs font-bold text-[#0B1230] block">
                    Payment Method
                  </span>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setMethod("upi")}
                      className={`p-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                        method === "upi"
                          ? "bg-[#0A2EB8] text-white border-[#0A2EB8]"
                          : "bg-white text-[#0B1230] border-[#0A2EB8]/20"
                      }`}
                    >
                      <Smartphone className="w-4 h-4" />
                      <span>UPI Instant</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setMethod("card")}
                      className={`p-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                        method === "card"
                          ? "bg-[#0A2EB8] text-white border-[#0A2EB8]"
                          : "bg-white text-[#0B1230] border-[#0A2EB8]/20"
                      }`}
                    >
                      <CreditCard className="w-4 h-4" />
                      <span>Card / Netbank</span>
                    </button>
                  </div>

                  {method === "upi" && (
                    <label className="block">
                      <span className="text-[11px] font-semibold text-[#475569] block mb-1">
                        UPI ID (optional — PhonePe / GPay / Paytm)
                      </span>
                      <input
                        type="text"
                        value={upiHandle}
                        onChange={(e) => setUpiHandle(e.target.value)}
                        placeholder="you@okhdfcbank"
                        className="w-full text-xs"
                      />
                    </label>
                  )}
                </div>
              )}

              {errorMsg && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-950 flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-[#19C37D] shrink-0 mt-0.5" />
                <span>
                  Your slot locks only after server cryptographic verification. Cancelable up to 1 hour prior for full refund review.
                </span>
              </div>

              <motion.button
                type="submit"
                whileHover={!processing ? { scale: 1.015 } : undefined}
                whileTap={!processing ? { scale: 0.97 } : undefined}
                disabled={processing}
                className="w-full py-3.5 px-5 rounded-full bg-[#3BACFD] hover:bg-[#2998ea] disabled:opacity-60 text-[#0021A5] font-extrabold text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-sm"
              >
                <Lock className="w-4 h-4" />
                <span>
                  {processing
                    ? "Verifying Payment & Locking Slot..."
                    : `Pay ₹${feeSplit.totalPayableInr} & Confirm Booking`}
                </span>
              </motion.button>
            </form>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
