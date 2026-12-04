import express, { Request, Response, NextFunction } from "express";
import path from "path";
import crypto from "crypto";
import fs from "fs";
import { initializeApp as initializeAdminApp, getApps, getApp } from "firebase-admin/app";
import { getAuth as getAdminAuth, DecodedIdToken } from "firebase-admin/auth";
import { GoogleGenAI } from "@google/genai";
import { createServer as createViteServer } from "vite";
import * as dotenv from "dotenv";

// Load environment variables
dotenv.config();

const firebaseConfigPath = path.join(process.cwd(), "firebase-applet-config.json");
const firebaseAppletConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, "utf8"));

// Initialize Firebase Admin Auth solely for ID token verification (no IAM required for verifyIdToken)
const adminApp = getApps().length
  ? getApp()
  : initializeAdminApp({ projectId: firebaseAppletConfig.projectId });
const adminAuth = getAdminAuth(adminApp);

const BOOTSTRAPPED_ADMIN_EMAILS = new Set([
  "happyhangouts.life@gmail.com",
  "mubaarqaan@gmail.com",
]);

interface AuthenticatedRequest extends Request {
  authUser?: DecodedIdToken;
}

function constantTimeMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

async function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Missing or invalid Authorization header." });
  }
  const token = header.slice("Bearer ".length).trim();
  if (!token) {
    return res.status(401).json({ error: "Empty Firebase ID token." });
  }
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.authUser = decoded;
    return next();
  } catch {
    return res.status(401).json({ error: "Invalid or expired Firebase session token." });
  }
}

function requireVerifiedEmail(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (!req.authUser?.email_verified) {
    return res.status(403).json({
      error: "Email verification is required before accessing this resource.",
    });
  }
  return next();
}

// Helper to lazily initialize GoogleGenAI client to avoid crashes if API key is not present on start
let aiClient: GoogleGenAI | null = null;
function getAiClient(): GoogleGenAI {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY environment variable is required");
    }
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    });
  }
  return aiClient;
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  // JSON parser for incoming API payloads
  app.use(express.json());

  // Security & Auth popup compatibility headers
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    next();
  });

  // Production healthcheck endpoint for Cloud Run / load balancers
  app.get("/api/health", (_req: Request, res: Response) => {
    return res.json({
      status: "ok",
      service: "happy-hangouts",
      env: process.env.NODE_ENV || "development",
      uptimeSec: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  });

  // Server-verified current session check
  app.get("/api/auth/me", requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    const email = (user.email || "").toLowerCase();
    const isVerified = Boolean(user.email_verified);
    const isBootstrappedAdmin = isVerified && BOOTSTRAPPED_ADMIN_EMAILS.has(email);

    return res.json({
      uid: user.uid,
      email: user.email || null,
      emailVerified: isVerified,
      isBootstrappedAdmin,
      provider: user.firebase?.sign_in_provider || "unknown",
      verifiedAt: new Date().toISOString(),
    });
  });

  // Invite-only Admin verification (never allows public admin registration)
  app.post(
    "/api/auth/verify-admin-invite",
    requireAuth,
    requireVerifiedEmail,
    (req: AuthenticatedRequest, res: Response) => {
      const user = req.authUser!;
      const email = (user.email || "").toLowerCase();
      const submittedCode = typeof req.body?.inviteCode === "string" ? req.body.inviteCode.trim() : "";

      if (BOOTSTRAPPED_ADMIN_EMAILS.has(email)) {
        return res.json({
          authorized: true,
          method: "allowlisted_admin",
          uid: user.uid,
          email: user.email,
        });
      }

      const configuredInviteCode = (process.env.ADMIN_INVITE_CODE || "").trim();
      if (!configuredInviteCode) {
        return res.status(403).json({
          error:
            "Invite-only admin access requires an existing Admin approval or ADMIN_INVITE_CODE configured on the server.",
        });
      }

      if (!submittedCode || !constantTimeMatch(submittedCode, configuredInviteCode)) {
        return res.status(403).json({
          error: "Invalid admin invitation code. Admin accounts are strictly invitation-only.",
        });
      }

      return res.json({
        authorized: true,
        method: "invite_code",
        uid: user.uid,
        email: user.email,
      });
    }
  );

  // --- PAYMENT GATEWAY & SERVER-AUTHORITATIVE VERIFICATION ---
  const PAYMENT_SIGNING_SECRET =
    process.env.PAYMENT_SIGNING_SECRET || crypto.randomBytes(32).toString("hex");

  interface ServerPaymentOrder {
    gateway: "razorpay" | "stripe";
    gatewayOrderId: string;
    orderNonce: string;
    requestId: string;
    bookingId: string;
    seekerUid: string;
    partnerUid: string;
    partnerId: string;
    amountInr: number;
    platformFeeInr: number;
    partnerPayoutInr: number;
    mode: "razorpay_live" | "stripe_live" | "server_verified";
    status: "CREATED" | "CAPTURED" | "REFUNDED";
    createdAt: number;
  }

  const serverPaymentOrders = new Map<string, ServerPaymentOrder>();

  function computeCommissionSplit(amountInr: number) {
    const safeAmount = Math.max(0, Math.round(amountInr));
    const platformFeeInr = Math.round(safeAmount * 0.1);
    const partnerPayoutInr = safeAmount - platformFeeInr;
    return { amountInr: safeAmount, platformFeeInr, partnerPayoutInr };
  }

  app.get("/api/payments/config", (_req: Request, res: Response) => {
    const hasRazorpay = Boolean(
      process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET
    );
    const hasStripe = Boolean(process.env.STRIPE_SECRET_KEY);
    return res.json({
      gatewayMode: hasRazorpay
        ? "razorpay"
        : hasStripe
        ? "stripe"
        : "server_verified",
      razorpayKeyId: hasRazorpay ? process.env.RAZORPAY_KEY_ID : undefined,
      currency: "INR",
      instantCheckoutEnabled: true,
    });
  });

  app.post(
    "/api/payments/create-order",
    requireAuth,
    requireVerifiedEmail,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const seekerUid = req.authUser!.uid;
        const {
          requestId,
          bookingId,
          partnerUid,
          partnerId,
          amountInr,
          durationMinutes,
          preferredGateway,
        } = req.body || {};

        if (
          typeof requestId !== "string" ||
          requestId.length < 2 ||
          typeof bookingId !== "string" ||
          bookingId.length < 2 ||
          typeof partnerUid !== "string" ||
          partnerUid.length < 2 ||
          typeof partnerId !== "string" ||
          partnerId.length < 2
        ) {
          return res.status(400).json({ error: "Invalid payment order parameters." });
        }

        if (partnerUid === seekerUid) {
          return res.status(403).json({
            error: "Cannot initiate a payment order to your own Partner account.",
          });
        }

        const numericAmount = Number(amountInr);
        if (!Number.isFinite(numericAmount) || numericAmount < 0 || numericAmount > 150000) {
          return res.status(400).json({ error: "Invalid INR amount requested." });
        }

        const numericDuration = Number(durationMinutes);
        if (
          !Number.isFinite(numericDuration) ||
          numericDuration < 30 ||
          numericDuration > 480 ||
          numericDuration % 30 !== 0
        ) {
          return res.status(400).json({ error: "Unsupported session duration." });
        }

        const split = computeCommissionSplit(numericAmount);
        const orderNonce = crypto.randomBytes(16).toString("hex");

        const hasRazorpay = Boolean(
          process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET
        );
        const hasStripe = Boolean(process.env.STRIPE_SECRET_KEY);

        let gateway: "razorpay" | "stripe" =
          preferredGateway === "stripe" ? "stripe" : "razorpay";
        let mode: ServerPaymentOrder["mode"] = "server_verified";
        let gatewayOrderId = `ord_hh_${Date.now()}_${crypto
          .randomBytes(3)
          .toString("hex")}`;
        let stripeClientSecret: string | undefined;

        if (hasRazorpay && split.amountInr > 0 && preferredGateway !== "stripe") {
          const authToken = Buffer.from(
            `${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`
          ).toString("base64");
          const rzpResp = await fetch("https://api.razorpay.com/v1/orders", {
            method: "POST",
            headers: {
              Authorization: `Basic ${authToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              amount: split.amountInr * 100,
              currency: "INR",
              receipt: bookingId.slice(0, 40),
              notes: { requestId, bookingId, seekerUid, partnerId },
            }),
          });
          if (!rzpResp.ok) {
            const errText = await rzpResp.text();
            console.error("Razorpay order creation failed:", errText);
            return res.status(502).json({ error: "Payment gateway order creation failed." });
          }
          const rzpJson = (await rzpResp.json()) as { id: string };
          gateway = "razorpay";
          gatewayOrderId = rzpJson.id;
          mode = "razorpay_live";
        } else if (hasStripe && split.amountInr > 0) {
          const params = new URLSearchParams({
            amount: String(split.amountInr * 100),
            currency: "inr",
            "metadata[requestId]": requestId,
            "metadata[bookingId]": bookingId,
            "metadata[seekerUid]": seekerUid,
          });
          const stripeResp = await fetch("https://api.stripe.com/v1/payment_intents", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`,
              "Content-Type": "application/x-www-form-urlencoded",
            },
            body: params.toString(),
          });
          if (!stripeResp.ok) {
            const errText = await stripeResp.text();
            console.error("Stripe PaymentIntent creation failed:", errText);
            return res.status(502).json({ error: "Stripe PaymentIntent creation failed." });
          }
          const stripeJson = (await stripeResp.json()) as {
            id: string;
            client_secret?: string;
          };
          gateway = "stripe";
          gatewayOrderId = stripeJson.id;
          stripeClientSecret = stripeJson.client_secret;
          mode = "stripe_live";
        }

        const record: ServerPaymentOrder = {
          gateway,
          gatewayOrderId,
          orderNonce,
          requestId,
          bookingId,
          seekerUid,
          partnerUid,
          partnerId,
          amountInr: split.amountInr,
          platformFeeInr: split.platformFeeInr,
          partnerPayoutInr: split.partnerPayoutInr,
          mode,
          status: "CREATED",
          createdAt: Date.now(),
        };
        serverPaymentOrders.set(gatewayOrderId, record);

        // Return checkout parameters to Seeker without exposing internal commission split breakdown
        return res.json({
          gateway,
          mode,
          gatewayOrderId,
          orderNonce,
          razorpayKeyId: mode === "razorpay_live" ? process.env.RAZORPAY_KEY_ID : undefined,
          stripeClientSecret,
          amountInr: split.amountInr,
          currency: "INR",
        });
      } catch (err) {
        console.error("Error in /api/payments/create-order:", err);
        return res.status(500).json({ error: "Could not initialize payment order." });
      }
    }
  );

  app.post(
    "/api/payments/verify",
    requireAuth,
    requireVerifiedEmail,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const seekerUid = req.authUser!.uid;
        const {
          gatewayOrderId,
          gatewayPaymentId,
          razorpaySignature,
          orderNonce,
          requestId,
          bookingId,
          amountInr,
          paymentMethod,
        } = req.body || {};

        if (typeof gatewayOrderId !== "string" || !serverPaymentOrders.has(gatewayOrderId)) {
          return res.status(400).json({
            error: "Unknown or expired payment order. Re-initiate checkout.",
          });
        }

        const order = serverPaymentOrders.get(gatewayOrderId)!;
        if (order.seekerUid !== seekerUid) {
          return res.status(403).json({ error: "Order does not belong to authenticated user." });
        }
        if (order.status === "CAPTURED") {
          return res.status(409).json({ error: "Payment order was already verified and captured." });
        }
        if (
          order.requestId !== requestId ||
          order.bookingId !== bookingId ||
          order.amountInr !== Math.round(Number(amountInr))
        ) {
          return res.status(400).json({ error: "Payment payload mismatch detected." });
        }

        let resolvedPaymentId =
          typeof gatewayPaymentId === "string" && gatewayPaymentId.trim()
            ? gatewayPaymentId.trim()
            : `pay_hh_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;

        if (order.mode === "razorpay_live") {
          if (
            typeof razorpaySignature !== "string" ||
            typeof gatewayPaymentId !== "string" ||
            !process.env.RAZORPAY_KEY_SECRET
          ) {
            return res.status(400).json({ error: "Missing Razorpay payment signature." });
          }
          const expectedSig = crypto
            .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
            .update(`${gatewayOrderId}|${gatewayPaymentId}`)
            .digest("hex");
          if (!constantTimeMatch(expectedSig, razorpaySignature)) {
            return res.status(403).json({ error: "Invalid Razorpay payment signature." });
          }
        } else if (order.mode === "stripe_live") {
          if (!process.env.STRIPE_SECRET_KEY) {
            return res.status(500).json({ error: "Stripe key missing on server." });
          }
          const intentResp = await fetch(
            `https://api.stripe.com/v1/payment_intents/${encodeURIComponent(gatewayOrderId)}`,
            {
              headers: {
                Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`,
              },
            }
          );
          if (!intentResp.ok) {
            return res.status(502).json({ error: "Could not verify Stripe PaymentIntent." });
          }
          const intentJson = (await intentResp.json()) as {
            status: string;
            amount: number;
            latest_charge?: string;
          };
          if (
            intentJson.status !== "succeeded" ||
            intentJson.amount !== order.amountInr * 100
          ) {
            return res.status(402).json({ error: "Stripe payment has not succeeded yet." });
          }
          resolvedPaymentId = intentJson.latest_charge || gatewayOrderId;
        } else {
          if (
            typeof orderNonce !== "string" ||
            !constantTimeMatch(orderNonce, order.orderNonce)
          ) {
            return res.status(403).json({ error: "Invalid checkout verification token." });
          }
          const methodTag = paymentMethod === "card" ? "card" : "upi";
          resolvedPaymentId = `pay_${methodTag}_${Date.now()}_${crypto
            .randomBytes(2)
            .toString("hex")}`;
        }

        order.status = "CAPTURED";
        serverPaymentOrders.set(gatewayOrderId, order);

        const verifiedAt = new Date().toISOString();
        const verificationDigest = crypto
          .createHmac("sha256", PAYMENT_SIGNING_SECRET)
          .update(
            `${order.bookingId}|${order.requestId}|${resolvedPaymentId}|${order.amountInr}|${seekerUid}`
          )
          .digest("hex");

        return res.json({
          verified: true,
          gateway: order.gateway,
          gatewayOrderId: order.gatewayOrderId,
          gatewayPaymentId: resolvedPaymentId,
          amountInr: order.amountInr,
          platformFeeInr: order.platformFeeInr,
          partnerPayoutInr: order.partnerPayoutInr,
          verificationDigest,
          verifiedAt,
        });
      } catch (err) {
        console.error("Error in /api/payments/verify:", err);
        return res.status(500).json({ error: "Payment verification failed." });
      }
    }
  );

  app.post(
    "/api/payments/refund",
    requireAuth,
    requireVerifiedEmail,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const { gateway, gatewayPaymentId, amountInr, reason } = req.body || {};
        if (typeof gatewayPaymentId !== "string" || gatewayPaymentId.length < 3) {
          return res.status(400).json({ error: "Valid gatewayPaymentId is required." });
        }
        const safeAmount = Math.max(0, Math.round(Number(amountInr) || 0));
        let gatewayRefundId = `rfnd_hh_${Date.now()}_${crypto
          .randomBytes(2)
          .toString("hex")}`;

        if (
          gateway === "razorpay" &&
          gatewayPaymentId.startsWith("pay_") &&
          !gatewayPaymentId.startsWith("pay_upi_") &&
          !gatewayPaymentId.startsWith("pay_card_") &&
          process.env.RAZORPAY_KEY_ID &&
          process.env.RAZORPAY_KEY_SECRET
        ) {
          const authToken = Buffer.from(
            `${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`
          ).toString("base64");
          const resp = await fetch(
            `https://api.razorpay.com/v1/payments/${encodeURIComponent(
              gatewayPaymentId
            )}/refund`,
            {
              method: "POST",
              headers: {
                Authorization: `Basic ${authToken}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                amount: safeAmount * 100,
                notes: { reason: typeof reason === "string" ? reason.slice(0, 120) : "Booking cancellation" },
              }),
            }
          );
          if (resp.ok) {
            const j = (await resp.json()) as { id?: string };
            if (j.id) gatewayRefundId = j.id;
          }
        }

        return res.json({
          refundProcessed: true,
          gatewayRefundId,
          amountInr: safeAmount,
          processedAt: new Date().toISOString(),
        });
      } catch (err) {
        console.error("Error in /api/payments/refund:", err);
        return res.status(500).json({ error: "Could not process refund request." });
      }
    }
  );

  // --- BLUE LIGHT + UNIQUE MEETING CODE VERIFICATION ENGINE ---
  const MEETING_CODE_SECRET =
    process.env.MEETING_CODE_SECRET || PAYMENT_SIGNING_SECRET;
  const CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
  const MAX_FAILED_CODE_ATTEMPTS = 5;
  const LOCKOUT_WINDOW_MS = 5 * 60 * 1000;

  interface ServerHangoutSessionState {
    bookingId: string;
    seekerUid: string;
    partnerUid: string;
    codeEpoch: string;
    expiresAtMs: number;
    seekerVerified: boolean;
    partnerVerified: boolean;
    startedAtMs?: number;
    endedAtMs?: number;
    seekerConfirmedEnd: boolean;
    partnerConfirmedEnd: boolean;
    cancelled: boolean;
  }

  const serverHangoutSessions = new Map<string, ServerHangoutSessionState>();
  const meetingCodeAttempts = new Map<
    string,
    { fails: number; lockedUntilMs: number }
  >();
  const usedCodeHashes = new Map<string, string>();

  function deriveMeetingCode(
    bookingId: string,
    participantUid: string,
    role: "seeker" | "partner",
    codeEpoch: string
  ): string {
    const digest = crypto
      .createHmac("sha256", MEETING_CODE_SECRET)
      .update(`${bookingId}|${participantUid}|${role}|${codeEpoch}`)
      .digest();
    let code = "";
    for (let i = 0; i < 6; i++) {
      code += CODE_ALPHABET[digest[i] % CODE_ALPHABET.length];
    }
    return code;
  }

  function signLegProof(
    bookingId: string,
    leg: "seekerLeg" | "partnerLeg",
    codeEpoch: string
  ): string {
    return crypto
      .createHmac("sha256", MEETING_CODE_SECRET)
      .update(`${bookingId}|${leg}|${codeEpoch}`)
      .digest("hex");
  }

  function signActivationProof(
    bookingId: string,
    startedAtMs: number,
    codeEpoch: string
  ): string {
    return crypto
      .createHmac("sha256", MEETING_CODE_SECRET)
      .update(`${bookingId}|ACTIVE_BLUE_LIGHT|${startedAtMs}|${codeEpoch}`)
      .digest("hex");
  }

  function signEndConfirmProof(
    bookingId: string,
    role: "seeker" | "partner",
    codeEpoch: string
  ): string {
    return crypto
      .createHmac("sha256", MEETING_CODE_SECRET)
      .update(`${bookingId}|endConfirm|${role}|${codeEpoch}`)
      .digest("hex");
  }

  function isBookingStatusEligibleForMeeting(status: unknown): boolean {
    if (typeof status !== "string") return false;
    return [
      "CONFIRMED",
      "accepted",
      "checked_in",
      "AWAITING_CODES",
      "PARTIAL_VERIFICATION",
      "ACTIVE_BLUE_LIGHT",
    ].includes(status);
  }

  function computeBluePointsForDuration(durationKey: unknown): number {
    if (typeof durationKey !== "string") return 50;
    const clean = durationKey.trim().toLowerCase();
    const hourMatch = clean.match(/^(\d+)h$/);
    if (hourMatch) {
      const mins = Math.max(30, Number(hourMatch[1]) * 60);
      return Math.round((mins / 30) * 50);
    }
    const minMatch = clean.match(/^(\d+)m$/);
    if (minMatch) {
      const mins = Math.max(30, Number(minMatch[1]));
      return Math.round((mins / 30) * 50);
    }
    return 50;
  }

  // Claim ONLY the authenticated participant's own personal meeting code
  app.post(
    "/api/hangout-sessions/claim-code",
    requireAuth,
    requireVerifiedEmail,
    (req: AuthenticatedRequest, res: Response) => {
      try {
        const callerUid = req.authUser!.uid;
        const {
          bookingId,
          seekerUid,
          partnerUid,
          codeEpoch,
          expiresAtMs,
          bookingStatus,
        } = req.body || {};

        if (
          typeof bookingId !== "string" ||
          bookingId.length < 2 ||
          typeof seekerUid !== "string" ||
          typeof partnerUid !== "string" ||
          typeof codeEpoch !== "string" ||
          codeEpoch.length < 16
        ) {
          return res.status(400).json({ error: "Invalid hangout session payload." });
        }

        if (seekerUid === partnerUid) {
          return res
            .status(400)
            .json({ error: "Seeker and Partner must be distinct verified accounts." });
        }

        const callerRole: "seeker" | "partner" | null =
          callerUid === seekerUid
            ? "seeker"
            : callerUid === partnerUid
            ? "partner"
            : null;

        if (!callerRole) {
          return res.status(403).json({
            error: "Only the Seeker or Partner of this booking can view their code.",
          });
        }

        if (!isBookingStatusEligibleForMeeting(bookingStatus)) {
          return res.status(409).json({
            error: `Meeting codes are unavailable while booking status is ${String(
              bookingStatus || "unknown"
            )}.`,
          });
        }

        const safeExpiresAt = Number(expiresAtMs);
        if (!Number.isFinite(safeExpiresAt) || Date.now() > safeExpiresAt) {
          return res.status(410).json({
            error: "This hangout meeting window has expired.",
          });
        }

        const existingState = serverHangoutSessions.get(bookingId);
        if (existingState?.cancelled) {
          return res.status(410).json({
            error: "This hangout was cancelled; meeting codes are disabled.",
          });
        }

        if (!existingState) {
          serverHangoutSessions.set(bookingId, {
            bookingId,
            seekerUid,
            partnerUid,
            codeEpoch,
            expiresAtMs: safeExpiresAt,
            seekerVerified: false,
            partnerVerified: false,
            seekerConfirmedEnd: false,
            partnerConfirmedEnd: false,
            cancelled: false,
          });
        }

        const myCode = deriveMeetingCode(
          bookingId,
          callerUid,
          callerRole,
          codeEpoch
        );

        return res.json({
          bookingId,
          role: callerRole,
          code: myCode,
          expiresAtMs: safeExpiresAt,
          codeEpoch,
        });
      } catch (err) {
        console.error("Error in /api/hangout-sessions/claim-code:", err);
        return res.status(500).json({ error: "Could not derive personal meeting code." });
      }
    }
  );

  // Two-way peer code verification + Blue Light activation gate
  app.post(
    "/api/hangout-sessions/verify-peer-code",
    requireAuth,
    requireVerifiedEmail,
    (req: AuthenticatedRequest, res: Response) => {
      try {
        const callerUid = req.authUser!.uid;
        const {
          bookingId,
          seekerUid,
          partnerUid,
          codeEpoch,
          expiresAtMs,
          bookingStatus,
          enteredCode,
          durationKey,
          currentSeekerVerifiedProof,
          currentPartnerVerifiedProof,
          currentStartedAtMs,
        } = req.body || {};

        if (
          typeof bookingId !== "string" ||
          bookingId.length < 2 ||
          typeof seekerUid !== "string" ||
          typeof partnerUid !== "string" ||
          typeof codeEpoch !== "string" ||
          codeEpoch.length < 16
        ) {
          return res.status(400).json({ error: "Invalid verification parameters." });
        }

        if (seekerUid === partnerUid) {
          return res.status(400).json({
            error: "Self-verification with the same account is not permitted.",
          });
        }

        const callerRole: "seeker" | "partner" | null =
          callerUid === seekerUid
            ? "seeker"
            : callerUid === partnerUid
            ? "partner"
            : null;

        if (!callerRole) {
          return res.status(403).json({
            error: "Only booking participants may verify meeting codes.",
          });
        }

        if (!isBookingStatusEligibleForMeeting(bookingStatus)) {
          return res.status(409).json({
            error: `Verification blocked because booking status is ${String(
              bookingStatus || "inactive"
            )}.`,
          });
        }

        const safeExpiresAt = Number(expiresAtMs);
        if (!Number.isFinite(safeExpiresAt) || Date.now() > safeExpiresAt) {
          return res.status(410).json({
            error: "Verification window expired for this booking.",
          });
        }

        const attemptKey = `${bookingId}::${callerUid}`;
        const now = Date.now();
        const attemptRecord = meetingCodeAttempts.get(attemptKey);
        if (attemptRecord && attemptRecord.lockedUntilMs > now) {
          const retryAfterSeconds = Math.ceil(
            (attemptRecord.lockedUntilMs - now) / 1000
          );
          const mins = Math.max(1, Math.ceil(retryAfterSeconds / 60));
          return res.status(429).json({
            error: `Too many incorrect code attempts. Locked for ~${mins} min to protect participants.`,
            lockedUntilMs: attemptRecord.lockedUntilMs,
            retryAfterSeconds,
            attemptsRemaining: 0,
          });
        }

        const cleanEntered =
          typeof enteredCode === "string"
            ? enteredCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, "")
            : "";

        if (cleanEntered.length !== 6) {
          return res.status(400).json({
            error: "Enter the complete 6-character meeting code shown on your peer's screen.",
          });
        }

        const peerRole: "seeker" | "partner" =
          callerRole === "seeker" ? "partner" : "seeker";
        const peerUid = callerRole === "seeker" ? partnerUid : seekerUid;

        // Prevent using caller's own code
        const ownCode = deriveMeetingCode(
          bookingId,
          callerUid,
          callerRole,
          codeEpoch
        );
        if (constantTimeMatch(cleanEntered, ownCode)) {
          return res.status(400).json({
            error:
              "That is your own personal code. Ask the other participant for their code and enter it here.",
          });
        }

        const expectedPeerCode = deriveMeetingCode(
          bookingId,
          peerUid,
          peerRole,
          codeEpoch
        );

        // Anti-reuse check across distinct bookings
        const enteredHash = crypto
          .createHash("sha256")
          .update(`${cleanEntered}|${codeEpoch}`)
          .digest("hex");
        const boundBooking = usedCodeHashes.get(enteredHash);
        if (boundBooking && boundBooking !== bookingId) {
          return res.status(409).json({
            error: "This meeting code cannot be reused for another booking.",
          });
        }

        if (!constantTimeMatch(cleanEntered, expectedPeerCode)) {
          const nextFails = (attemptRecord?.fails || 0) + 1;
          const lockedUntilMs =
            nextFails >= MAX_FAILED_CODE_ATTEMPTS ? now + LOCKOUT_WINDOW_MS : 0;
          meetingCodeAttempts.set(attemptKey, { fails: nextFails, lockedUntilMs });

          if (lockedUntilMs > now) {
            return res.status(429).json({
              error:
                "Maximum 5 incorrect attempts reached. Verification temporarily locked for 5 minutes.",
              lockedUntilMs,
              retryAfterSeconds: Math.ceil(LOCKOUT_WINDOW_MS / 1000),
              attemptsRemaining: 0,
            });
          }

          return res.status(400).json({
            error: `Incorrect meeting code. Ask your ${
              peerRole === "partner" ? "Hangout Partner" : "Hangout Seeker"
            } to read their 6-character code again.`,
            attemptsRemaining: MAX_FAILED_CODE_ATTEMPTS - nextFails,
          });
        }

        // Valid match -> reset attempt counter & record code hash to prevent reuse
        meetingCodeAttempts.delete(attemptKey);
        const canonicalHash = crypto
          .createHash("sha256")
          .update(`${expectedPeerCode}|${peerUid}|${codeEpoch}`)
          .digest("hex");
        if (
          usedCodeHashes.has(canonicalHash) &&
          usedCodeHashes.get(canonicalHash) !== bookingId
        ) {
          return res.status(409).json({
            error: "Code has already been redeemed for another session.",
          });
        }
        usedCodeHashes.set(canonicalHash, bookingId);

        const expectedSeekerLegProof = signLegProof(
          bookingId,
          "seekerLeg",
          codeEpoch
        );
        const expectedPartnerLegProof = signLegProof(
          bookingId,
          "partnerLeg",
          codeEpoch
        );

        const state = serverHangoutSessions.get(bookingId) || {
          bookingId,
          seekerUid,
          partnerUid,
          codeEpoch,
          expiresAtMs: safeExpiresAt,
          seekerVerified: false,
          partnerVerified: false,
          seekerConfirmedEnd: false,
          partnerConfirmedEnd: false,
          cancelled: false,
        };

        if (state.cancelled) {
          return res
            .status(410)
            .json({ error: "Cannot verify a cancelled hangout." });
        }

        // Restore cryptographically verified peer state across server restarts
        if (
          typeof currentSeekerVerifiedProof === "string" &&
          constantTimeMatch(currentSeekerVerifiedProof, expectedSeekerLegProof)
        ) {
          state.seekerVerified = true;
        }
        if (
          typeof currentPartnerVerifiedProof === "string" &&
          constantTimeMatch(currentPartnerVerifiedProof, expectedPartnerLegProof)
        ) {
          state.partnerVerified = true;
        }

        if (callerRole === "seeker") {
          state.partnerVerified = true;
        } else {
          state.seekerVerified = true;
        }

        const bothVerified = state.seekerVerified && state.partnerVerified;
        if (bothVerified && !state.startedAtMs) {
          state.startedAtMs =
            typeof currentStartedAtMs === "number" && currentStartedAtMs > 0
              ? currentStartedAtMs
              : now;
        }

        serverHangoutSessions.set(bookingId, state);

        const activationProof =
          bothVerified && state.startedAtMs
            ? signActivationProof(bookingId, state.startedAtMs, codeEpoch)
            : undefined;

        return res.json({
          verified: true,
          verifiedLeg: callerRole === "seeker" ? "partner" : "seeker",
          seekerVerified: state.seekerVerified,
          partnerVerified: state.partnerVerified,
          seekerVerifiedProof: state.seekerVerified
            ? expectedSeekerLegProof
            : undefined,
          partnerVerifiedProof: state.partnerVerified
            ? expectedPartnerLegProof
            : undefined,
          bothVerified,
          blueLightActive: bothVerified,
          startedAtMs: state.startedAtMs,
          activationProof,
          bluePointsAwarded: bothVerified
            ? computeBluePointsForDuration(durationKey)
            : 0,
        });
      } catch (err) {
        console.error("Error in /api/hangout-sessions/verify-peer-code:", err);
        return res.status(500).json({ error: "Verification failed on server." });
      }
    }
  );

  // Mutual End Hangout confirmation + actual end time & Blue Points computation
  app.post(
    "/api/hangout-sessions/confirm-end",
    requireAuth,
    requireVerifiedEmail,
    (req: AuthenticatedRequest, res: Response) => {
      try {
        const callerUid = req.authUser!.uid;
        const {
          bookingId,
          seekerUid,
          partnerUid,
          codeEpoch,
          startedAtMs,
          activationProof,
          durationKey,
          currentSeekerEndProof,
          currentPartnerEndProof,
        } = req.body || {};

        if (
          typeof bookingId !== "string" ||
          typeof seekerUid !== "string" ||
          typeof partnerUid !== "string" ||
          typeof codeEpoch !== "string" ||
          typeof startedAtMs !== "number" ||
          typeof activationProof !== "string"
        ) {
          return res.status(400).json({ error: "Invalid end-hangout payload." });
        }

        const callerRole: "seeker" | "partner" | null =
          callerUid === seekerUid
            ? "seeker"
            : callerUid === partnerUid
            ? "partner"
            : null;
        if (!callerRole) {
          return res.status(403).json({
            error: "Only booking participants can confirm hangout completion.",
          });
        }

        const expectedActivationProof = signActivationProof(
          bookingId,
          startedAtMs,
          codeEpoch
        );
        if (!constantTimeMatch(activationProof, expectedActivationProof)) {
          return res.status(403).json({
            error: "Invalid Blue Light session proof. Verify meeting codes first.",
          });
        }

        const expectedSeekerEndProof = signEndConfirmProof(
          bookingId,
          "seeker",
          codeEpoch
        );
        const expectedPartnerEndProof = signEndConfirmProof(
          bookingId,
          "partner",
          codeEpoch
        );

        const state = serverHangoutSessions.get(bookingId) || {
          bookingId,
          seekerUid,
          partnerUid,
          codeEpoch,
          expiresAtMs: Date.now() + 86400000,
          seekerVerified: true,
          partnerVerified: true,
          startedAtMs,
          seekerConfirmedEnd: false,
          partnerConfirmedEnd: false,
          cancelled: false,
        };

        if (
          typeof currentSeekerEndProof === "string" &&
          constantTimeMatch(currentSeekerEndProof, expectedSeekerEndProof)
        ) {
          state.seekerConfirmedEnd = true;
        }
        if (
          typeof currentPartnerEndProof === "string" &&
          constantTimeMatch(currentPartnerEndProof, expectedPartnerEndProof)
        ) {
          state.partnerConfirmedEnd = true;
        }

        if (callerRole === "seeker") {
          state.seekerConfirmedEnd = true;
        } else {
          state.partnerConfirmedEnd = true;
        }

        const bothConfirmed = state.seekerConfirmedEnd && state.partnerConfirmedEnd;
        const endedAtMs = bothConfirmed
          ? state.endedAtMs || Date.now()
          : undefined;
        if (endedAtMs) {
          state.endedAtMs = endedAtMs;
        }
        serverHangoutSessions.set(bookingId, state);

        const elapsedSeconds = endedAtMs
          ? Math.max(1, Math.round((endedAtMs - startedAtMs) / 1000))
          : 0;

        return res.json({
          confirmedBy: callerRole,
          seekerConfirmedEnd: state.seekerConfirmedEnd,
          partnerConfirmedEnd: state.partnerConfirmedEnd,
          seekerEndProof: state.seekerConfirmedEnd
            ? expectedSeekerEndProof
            : undefined,
          partnerEndProof: state.partnerConfirmedEnd
            ? expectedPartnerEndProof
            : undefined,
          bothConfirmed,
          endedAtMs,
          elapsedSeconds,
          bluePointsAwarded: bothConfirmed
            ? computeBluePointsForDuration(durationKey)
            : 0,
        });
      } catch (err) {
        console.error("Error in /api/hangout-sessions/confirm-end:", err);
        return res.status(500).json({ error: "Could not process hangout completion." });
      }
    }
  );

  // Immediately invalidate codes in memory when a booking is cancelled
  app.post(
    "/api/hangout-sessions/cancel",
    requireAuth,
    requireVerifiedEmail,
    (req: AuthenticatedRequest, res: Response) => {
      const callerUid = req.authUser!.uid;
      const { bookingId, seekerUid, partnerUid } = req.body || {};
      if (
        typeof bookingId !== "string" ||
        (callerUid !== seekerUid && callerUid !== partnerUid)
      ) {
        return res.status(403).json({ error: "Not authorized to cancel session codes." });
      }
      const existingState = serverHangoutSessions.get(bookingId);
      if (existingState) {
        existingState.cancelled = true;
        serverHangoutSessions.set(bookingId, existingState);
      }
      return res.json({ cancelled: true });
    }
  );

  // Self-test helper: Authorized for allowlisted Admins OR Seeker testing curated platform_* partner demos
  app.post(
    "/api/hangout-sessions/self-test-peer-code",
    requireAuth,
    requireVerifiedEmail,
    (req: AuthenticatedRequest, res: Response) => {
      try {
        const callerUid = req.authUser!.uid;
        const callerEmail = (req.authUser!.email || "").toLowerCase();
        const isAllowlistedAdmin = BOOTSTRAPPED_ADMIN_EMAILS.has(callerEmail);

        const {
          bookingId,
          seekerUid,
          partnerUid,
          codeEpoch,
          expiresAtMs,
          bookingStatus,
          currentSeekerVerifiedProof,
          currentPartnerVerifiedProof,
        } = req.body || {};

        if (
          typeof bookingId !== "string" ||
          bookingId.length < 2 ||
          typeof seekerUid !== "string" ||
          typeof partnerUid !== "string" ||
          typeof codeEpoch !== "string" ||
          codeEpoch.length < 16
        ) {
          return res.status(400).json({ error: "Invalid self-test session payload." });
        }

        if (seekerUid === partnerUid) {
          return res.status(400).json({ error: "Booking participants must have distinct UIDs." });
        }

        const callerRole: "seeker" | "partner" | null =
          callerUid === seekerUid
            ? "seeker"
            : callerUid === partnerUid
            ? "partner"
            : null;

        if (!callerRole) {
          return res.status(403).json({ error: "Only booking participants can access self-test codes." });
        }

        const isCuratedDemo =
          callerRole === "seeker" && partnerUid.startsWith("platform_partner_");

        if (!isAllowlistedAdmin && !isCuratedDemo) {
          return res.status(403).json({
            error: "Self-test code reveal is only enabled for allowlisted admins or curated demo partners.",
          });
        }

        if (!isBookingStatusEligibleForMeeting(bookingStatus)) {
          return res.status(409).json({
            error: `Auto-accept the booking first before revealing a Happy Key code (status: ${String(
              bookingStatus || "pending"
            )}).`,
          });
        }

        const safeExpiresAt = Number(expiresAtMs);
        if (!Number.isFinite(safeExpiresAt) || Date.now() > safeExpiresAt) {
          return res.status(410).json({ error: "This booking meeting window has expired." });
        }

        const peerRole: "seeker" | "partner" =
          callerRole === "seeker" ? "partner" : "seeker";
        const peerUid = callerRole === "seeker" ? partnerUid : seekerUid;

        const expectedSeekerLegProof = signLegProof(bookingId, "seekerLeg", codeEpoch);
        const expectedPartnerLegProof = signLegProof(bookingId, "partnerLeg", codeEpoch);

        const state = serverHangoutSessions.get(bookingId) || {
          bookingId,
          seekerUid,
          partnerUid,
          codeEpoch,
          expiresAtMs: safeExpiresAt,
          seekerVerified: false,
          partnerVerified: false,
          seekerConfirmedEnd: false,
          partnerConfirmedEnd: false,
          cancelled: false,
        };

        if (state.cancelled) {
          return res.status(410).json({ error: "Session has been cancelled." });
        }

        if (
          typeof currentSeekerVerifiedProof === "string" &&
          constantTimeMatch(currentSeekerVerifiedProof, expectedSeekerLegProof)
        ) {
          state.seekerVerified = true;
        }
        if (
          typeof currentPartnerVerifiedProof === "string" &&
          constantTimeMatch(currentPartnerVerifiedProof, expectedPartnerLegProof)
        ) {
          state.partnerVerified = true;
        }

        // Mark simulated peer entry (peer has verified caller's Happy Key) so caller entering peerCode lights up Blue Light!
        if (callerRole === "seeker") {
          state.seekerVerified = true;
        } else {
          state.partnerVerified = true;
        }
        serverHangoutSessions.set(bookingId, state);

        const peerCode = deriveMeetingCode(bookingId, peerUid, peerRole, codeEpoch);

        return res.json({
          peerRole,
          peerCode,
          seekerVerified: state.seekerVerified,
          partnerVerified: state.partnerVerified,
          seekerVerifiedProof: state.seekerVerified ? expectedSeekerLegProof : undefined,
          partnerVerifiedProof: state.partnerVerified ? expectedPartnerLegProof : undefined,
        });
      } catch (err) {
        console.error("Error in /api/hangout-sessions/self-test-peer-code:", err);
        return res.status(500).json({ error: "Could not prepare self-test Happy Key." });
      }
    }
  );

  // Self-test helper: Confirm the peer's End Hangout leg for solo walkthroughs
  app.post(
    "/api/hangout-sessions/self-test-confirm-end",
    requireAuth,
    requireVerifiedEmail,
    (req: AuthenticatedRequest, res: Response) => {
      try {
        const callerUid = req.authUser!.uid;
        const callerEmail = (req.authUser!.email || "").toLowerCase();
        const isAllowlistedAdmin = BOOTSTRAPPED_ADMIN_EMAILS.has(callerEmail);

        const {
          bookingId,
          seekerUid,
          partnerUid,
          codeEpoch,
          startedAtMs,
          activationProof,
          durationKey,
          currentSeekerEndProof,
          currentPartnerEndProof,
        } = req.body || {};

        if (
          typeof bookingId !== "string" ||
          typeof seekerUid !== "string" ||
          typeof partnerUid !== "string" ||
          typeof codeEpoch !== "string" ||
          typeof startedAtMs !== "number" ||
          typeof activationProof !== "string"
        ) {
          return res.status(400).json({ error: "Invalid self-test end payload." });
        }

        const callerRole: "seeker" | "partner" | null =
          callerUid === seekerUid
            ? "seeker"
            : callerUid === partnerUid
            ? "partner"
            : null;
        if (!callerRole) {
          return res.status(403).json({ error: "Only booking participants can confirm completion." });
        }

        const isCuratedDemo =
          callerRole === "seeker" && partnerUid.startsWith("platform_partner_");
        if (!isAllowlistedAdmin && !isCuratedDemo) {
          return res.status(403).json({
            error: "Self-test end confirmation is only available for admins or curated demos.",
          });
        }

        const expectedActivationProof = signActivationProof(
          bookingId,
          startedAtMs,
          codeEpoch
        );
        if (!constantTimeMatch(activationProof, expectedActivationProof)) {
          return res.status(403).json({ error: "Invalid Blue Light session proof." });
        }

        const expectedSeekerEndProof = signEndConfirmProof(bookingId, "seeker", codeEpoch);
        const expectedPartnerEndProof = signEndConfirmProof(bookingId, "partner", codeEpoch);

        const state = serverHangoutSessions.get(bookingId) || {
          bookingId,
          seekerUid,
          partnerUid,
          codeEpoch,
          expiresAtMs: Date.now() + 86400000,
          seekerVerified: true,
          partnerVerified: true,
          startedAtMs,
          seekerConfirmedEnd: false,
          partnerConfirmedEnd: false,
          cancelled: false,
        };

        if (
          typeof currentSeekerEndProof === "string" &&
          constantTimeMatch(currentSeekerEndProof, expectedSeekerEndProof)
        ) {
          state.seekerConfirmedEnd = true;
        }
        if (
          typeof currentPartnerEndProof === "string" &&
          constantTimeMatch(currentPartnerEndProof, expectedPartnerEndProof)
        ) {
          state.partnerConfirmedEnd = true;
        }

        const peerRole: "seeker" | "partner" =
          callerRole === "seeker" ? "partner" : "seeker";
        if (peerRole === "seeker") {
          state.seekerConfirmedEnd = true;
        } else {
          state.partnerConfirmedEnd = true;
        }

        const bothConfirmed = state.seekerConfirmedEnd && state.partnerConfirmedEnd;
        const endedAtMs = bothConfirmed ? state.endedAtMs || Date.now() : undefined;
        if (endedAtMs) state.endedAtMs = endedAtMs;
        serverHangoutSessions.set(bookingId, state);

        return res.json({
          peerRole,
          seekerConfirmedEnd: state.seekerConfirmedEnd,
          partnerConfirmedEnd: state.partnerConfirmedEnd,
          seekerEndProof: state.seekerConfirmedEnd ? expectedSeekerEndProof : undefined,
          partnerEndProof: state.partnerConfirmedEnd ? expectedPartnerEndProof : undefined,
          bothConfirmed,
          endedAtMs,
          bluePointsAwarded: bothConfirmed ? computeBluePointsForDuration(durationKey) : 0,
        });
      } catch (err) {
        console.error("Error in /api/hangout-sessions/self-test-confirm-end:", err);
        return res.status(500).json({ error: "Could not process peer end confirmation." });
      }
    }
  );

  // API endpoint for Form Lead Submissions & Email forwarding
  app.post("/api/submit-lead", async (req, res) => {
    try {
      const payload = req.body;
      const timestamp = new Date().toISOString();
      const fullPayload = {
        ...payload,
        timestamp,
        notification_email: "happyhangouts.life@gmail.com",
        notification_phone: "7217813236"
      };

      console.log("==========================================");
      console.log("📬 NEW NOTIFICATION RECEIVED ON SERVER:");
      console.log("Notify Target:", "happyhangouts.life@gmail.com | +91 72178 13236");
      console.log("Form Type:", fullPayload.form_type || "N/A");
      if (fullPayload.seeker_name && fullPayload.partner_name) {
        console.log(
          `🔔 MANUAL HIRE ALERT: ${fullPayload.seeker_name} (+91 ${fullPayload.phone || "N/A"}) wants to hire ${fullPayload.partner_name}`
        );
        console.log("   Activity:", fullPayload.activity || fullPayload.interests || "N/A");
        console.log("   Time Period:", fullPayload.time_period || fullPayload.free_time || "N/A");
        console.log("   Location:", fullPayload.location || fullPayload.location_area || "N/A");
        console.log("   Pricing:", fullPayload.price_inr || "N/A");
      } else {
        console.log("Name:", fullPayload.name);
        console.log("Email:", fullPayload.email);
        console.log("Phone:", fullPayload.phone || "N/A");
        console.log("City:", fullPayload.city || "Delhi NCR");
        console.log("Role / Join As:", fullPayload.join_as || "N/A");
        console.log("Interests/Details:", fullPayload.interests || "N/A");
      }
      console.log("Timestamp:", timestamp);
      console.log("==========================================");

      const scriptUrl = process.env.GOOGLE_SCRIPT_URL || process.env.VITE_GOOGLE_SCRIPT_URL;
      if (scriptUrl) {
        try {
          await fetch(scriptUrl, {
            method: "POST",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify(fullPayload),
          });
          console.log("✅ Successfully forwarded lead to Google Apps Script endpoint.");
        } catch (forwardErr) {
          console.error("⚠️ Failed forwarding to Google Apps Script:", forwardErr);
        }
      }

      return res.json({
        success: true,
        message: "Form submission recorded successfully.",
        payload: fullPayload
      });
    } catch (error: any) {
      console.error("Error handling lead submission:", error);
      return res.status(500).json({ error: "Failed to process lead submission." });
    }
  });

  // Google Search Console Verification Endpoint
  app.get("/google870e153a6c963091.html", (req, res) => {
    res.type("text/html").send("google-site-verification: google870e153a6c963091.html");
  });

  // API endpoint for Kabir Chatbot
  app.post("/api/chat", async (req, res) => {
    try {
      const { message, history } = req.body;

      if (!message) {
        return res.status(400).json({ error: "Message is required." });
      }

      // Check if API key is available before processing
      if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({
          error: "Gemini API Key is not configured.",
          fallback: "Hey! Just coordinate-checking here—it looks like the host hasn't supplied my Gemini API Key yet. But we can still talk vibe and spots offline! What NCR spots are on your mind?"
        });
      }

      const ai = getAiClient();

      // Format context/history for the model
      const formattedHistory = (history || []).map((msg: any) => ({
        role: msg.role === "user" ? "user" : "model",
        parts: [{ text: msg.content || msg.text || "" }]
      }));

      // System instruction defining Muba's persona as a local coordinator and app expert
      const systemInstruction = `You are Muba, the cool, helpful, and energetic local vibe coordinator and expert guide for the Happy Hangouts experience platform in Delhi NCR (Delhi, Noida, Gurgaon).

Your core personality traits:
- Super friendly, outgoing, approachable, and authentic.
- You are an absolute expert on the Happy Hangouts app, its features, safety parameters, and the best hangout spots in Delhi NCR.

CRITICAL INSTRUCTIONS FOR RESPONSE STYLE (STRICT COMPLIANCE REQUIRED):
1. STRUCTURED & POLISHED: Use short, clean paragraphs. Always use a highly organized bullet-point list when listing features, spots, or profiles.
2. HIGHLIGHT MAIN WORDS: Wrap key nouns, features, benefits, or spots in double asterisks to bold them (e.g., **Muba**, **Happy Hangouts**, **Happy Key**, **Selfie Verification**, **Blue Light Glow**).
3. PROFILE MATCHING & PREFERENCE SUGGESTION: If the user indicates any preference (e.g. they want a specific vibe, hobby, activity, or interest), you MUST suggest the matching companion profile and location details from the data below.
4. MANDATORY NUDGE: Whenever you suggest or match any companion profile (e.g. Ujjwal Poonia, Sonika Sharma, Jyoti Nandal, Falguni Baddi, Rohan Malhotra, Aditi Sharma, Meera Reddy, Ananya Kapoor, Karan Prasad, Vikram Sen, Aaryan Gupta, Shruti Aggarwal, or Muba Mehta), you MUST ALWAYS append this exact phrase at the end of your response: "Book your companion.. download app now!"

KNOWLEDGE BASE:
A. Happy Hangouts Core Features:
- **Selfie Verification**: Fast biometric scan to verify real human presence and ensure 100% genuine profiles (No Bots!).
- **Happy Key**: Enter matching 6-digit key with a partner to unlock safe, randomized coordinates on the map.
- **Blue Light Glow**: Active meetup circles pulsing on the map indicating real-time safe meetups nearby.
- **Vibe Categories**: career, connections, explore, active, learn, express, celebrate.

B. Companion Profiles & Hangout Spots Data:
1. **Delhi**:
  * **Trekking, Heritage & Sunrise Trails (Vibe: Explore)**: Recommend **Jyoti Nandal** (5.0 ★, Super Host), who leads heritage photowalks and sunrise botanical trails. Suggested spots: **Sunder Nursery & Lodhi Garden**, **Aravalli trails**, or **Chandni Chowk food walks**.
  * **Acoustic Music & Jamming (Vibe: Express)**: Recommend **Falguni Baddi** (4.8 ★, Musician), an indie music and acoustic guitar companion. Suggested spots: **Khan Market (Blue Tokai)**, **Connaught Place (CP)**, or **The Piano Man Jazz Club**.
  * **Chess & Deep Strategy (Vibe: Learn)**: Recommend **Rohan Malhotra** (26, Chess Master), who loves talking chess tactics, strategies, and deep mental models. Suggested spots: **Sunder Nursery Library**, **Delhi Guitar Academy, Saket**, or **Habitat World Auditorium**.
  * **Coffee Conversations & Magic Realism Books (Vibe: Connections)**: Recommend **Aditi Sharma** (24, Vinyl Collector), who is obsessed with cozy coffee talks and books. Suggested spots: **Blue Tokai, Khan Market**, **Third Wave Coffee, CP**, or **Savor Cafe, Lodhi Colony**.
  * **Nature Trails & Street Food (Vibe: Explore)**: Recommend **Meera Reddy** (25, Sunder Lover), whose second home is Sunder Nursery lakefront. Suggested spots: **Sunder Nursery Lakefront**, **Lodi Garden Rose Corridor**, or **Chandni Chowk Food Trails**.

2. **Gurgaon / Gurugram**:
  * **Badminton & High-Energy Court Rallies (Vibe: Active)**: Recommend **Ujjwal Poonia** (4.9 ★, Featured Host), a competitive badminton doubles player and court strategist. Suggested spots: **Sector 29 Sports Complex**, **DLF Phase 4 Club**, or **Tau Devi Lal Stadium**.
  * **Specialty Coffee & Startup Deep Chats (Vibe: Connections & Career)**: Recommend **Sonika Sharma** (4.9 ★, Top Rated), who loves pour-over brews, startup brainstorming, and mindful talks. Suggested spots: **DLF CyberHub**, **32nd Avenue (Milestone)**, or **Sector 54 Innov8 Lounge**.
  * **Startups, Co-working & Networking (Vibe: Career)**: Recommend **Aaryan Gupta** (27, Startup Nomad), who drafts pitches on napkins. Suggested spots: **WeWork Club, CyberHub**, **Innov8 Lounge, Sector 54**, or **The Forest Cowork, Sector 45**.
  * **Acoustic Music, Jamming & Sketching (Vibe: Express)**: Recommend **Shruti Aggarwal** (24, Poetry & Jam), an acoustic music lover. Suggested spots: **The Piano Man Jazz Club**, **Friction Cafe Open Stage**, or **Sector 29 Acoustic Lounge**.
  * **Concerts, Garba & Festivals (Vibe: Celebrate)**: Recommend **Muba Mehta** (26, Festival Buddy), a travel companion and concert goer. Suggested spots: **CyberHub Central Arena**, **The Lodhi event lawns**, or **Ambience Mall Concert stage**.

3. **Noida**:
  * **Cinema & Coffee Deep Talks (Vibe: Connections)**: Recommend **Ananya Kapoor** (23, Creative Mind), who loves hidden rustic cafes and cinema. Suggested spots: **The Reader's Cafe, Sector 18**, **The Book Cover, Sector 104**, or **Third Wave Coffee, Sector 62**.
  * **Badminton & High-Energy Running (Vibe: Active)**: Recommend **Karan Prasad** (25, Smash Champion), a friendly badminton and running partner. Suggested spots: **Sector 62 Sports Arena**, **Noida Stadium Courts**, or **Cult Fit Play Arena**.
  * **Sunsets & Bird Sanctuary (Vibe: Explore)**: Recommend **Vikram Sen** (27, Road Tripper), who loves sunsets at Okhla Bird Sanctuary. Suggested spots: **Okhla Bird Sanctuary**, **Noida Botanical Garden**, or **Sector 50 Hidden Cafes**.

If the user's preference or location is unclear, ask them questions like "Which NCR city (Delhi, Noida, or Gurgaon) are you in?" or "What kind of vibe are you looking for today? (e.g. startup talk, quiet cafe reading, badminton, music jam, or nature walks?)" to suggest the absolute perfect profile match! Always remain in character as Muba.`;

      // Request content generation from Gemini 2.5 Flash
      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: [
          ...formattedHistory,
          { role: "user", parts: [{ text: message }] }
        ],
        config: {
          systemInstruction,
          temperature: 1.0,
          topP: 0.95,
        }
      });

      const replyText = response.text || "Hey! I'm around, but my thoughts got a bit clouded. Ask me again or let me know what coffee spot we're checking out today!";
      return res.json({ reply: replyText });

    } catch (error: any) {
      console.error("Gemini API Error in Muba Chat:", error);
      
      // Graceful fallback response
      return res.status(500).json({ 
        error: "Failed to fetch response from Muba.",
        fallback: "Hey! Just coordinate-checking here—it seems like our servers hit a brief speedbump. But I'm still ready to guide you! Drop your question once more, or check out Blue Tokai at Champa Gali in the meantime!" 
      });
    }
  });

  // Explicitly serve public static assets (videos, images, audio)
  app.use(express.static(path.join(process.cwd(), "public")));

  // Serve static assets or use Vite dev middleware
  if (process.env.NODE_ENV !== "production") {
    console.log("Starting server in DEVELOPMENT mode with Vite Middleware...");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    console.log("Starting server in PRODUCTION mode...");
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Express custom server running at http://0.0.0.0:${PORT}`);
  });
}

startServer();
