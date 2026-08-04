import type { Request, Response } from "express";
import { Router } from "express";
import crypto from "crypto";
import { env } from "../config.js";
import { requireAuth, isPremium, type AuthedRequest } from "../middleware/auth.js";
import { prisma } from "../db.js";

export const billingRouter = Router();

type PlanKey = "trial" | "weekly" | "monthly" | "yearly";

const PLAN_DAYS: Record<PlanKey, number> = { trial: 2, weekly: 7, monthly: 30, yearly: 365 };
const PLAN_PRICES: Record<PlanKey, number> = {
  trial: env.PRICE_TRIAL_USD,
  weekly: env.PRICE_WEEKLY_USD,
  monthly: env.PRICE_MONTHLY_USD,
  yearly: env.PRICE_YEARLY_USD,
};

function paymentoConfigured() {
  return Boolean(env.PAYMENTO_API_KEY && env.PAYMENTO_SECRET_KEY);
}

function getIpnUrl() {
  return `${env.CLIENT_ORIGIN.replace(/\/$/, "")}/api/billing/paymento/ipn`;
}

function extendSubscription(current: Date | null, plan: PlanKey) {
  const now = Date.now();
  const base = current?.getTime() && current.getTime() > now ? current.getTime() : now;
  return new Date(base + PLAN_DAYS[plan] * 86400000);
}

function normalizeText(v: unknown): string {
  if (Array.isArray(v)) return v.map(normalizeText).filter(Boolean).join(" ");
  if (v == null) return "";
  return String(v);
}

function hmacUpper(payload: string | Buffer) {
  return crypto.createHmac("sha256", env.PAYMENTO_SECRET_KEY ?? "").update(payload).digest("hex").toUpperCase();
}

function verifyPaymentoCallback(raw: string | Buffer, signature: string | undefined) {
  if (!env.PAYMENTO_SECRET_KEY) return false;
  if (!signature) return false;
  return hmacUpper(raw) === signature.toUpperCase();
}

async function createPaymentoRequest(args: { userId: string; email: string; plan: PlanKey }) {
  const res = await fetch(env.PAYMENTO_REQUEST_URL, {
    method: "POST",
    headers: {
      "Api-key": env.PAYMENTO_API_KEY!,
      Accept: "text/plain",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      fiatAmount: PLAN_PRICES[args.plan].toFixed(2),
      fiatCurrency: "USD",
      ReturnUrl: `${env.CLIENT_ORIGIN.replace(/\/$/, "")}/subscription?success=1`,
      orderId: `${args.userId}:${args.plan}:${Date.now()}`,
      Speed: 1,
      additionalData: [
        { key: "userId", value: args.userId },
        { key: "plan", value: args.plan },
      ],
      EmailAddress: args.email,
    }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`paymento_request_failed_${res.status}:${text.slice(0, 300)}`);
  }

  const text = await res.text();
  let parsed: any = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = { token: text.trim() };
  }

  const token =
    parsed?.token ||
    parsed?.body?.token ||
    parsed?.body ||
    parsed?.data?.token ||
    parsed?.paymentLink?.token ||
    (typeof parsed === "string" ? parsed : null);
  if (!token) throw new Error("paymento_missing_token");
  return { token: String(token) };
}

async function verifyPaymentoOrder(orderId: string, token?: string) {
  if (!env.PAYMENTO_API_KEY) return false;
  const res = await fetch(env.PAYMENTO_VERIFY_URL, {
    method: "POST",
    headers: {
      "Api-key": env.PAYMENTO_API_KEY,
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ orderId, token }),
  });
  if (!res.ok) return false;
  const data = (await res.json()) as { status?: string; payment?: { status?: string } };
  const status = String(data.status ?? data.payment?.status ?? "").toLowerCase();
  return ["paid", "approve", "confirmed", "success"].includes(status);
}

billingRouter.post("/checkout", requireAuth, async (req: AuthedRequest, res) => {
  if (!paymentoConfigured()) return res.status(503).json({ error: "paymento_not_configured" });

  const plan = (req.body?.plan ?? "monthly") as PlanKey;
  if (!Object.hasOwn(PLAN_PRICES, plan)) return res.status(400).json({ error: "invalid_plan" });

  if (plan === "trial") {
    const user = req.user!;
    if (user.trialPurchasedAt) return res.status(400).json({ error: "trial_already_used" });
  }

  const payment = await createPaymentoRequest({ userId: req.user!.id, email: req.user!.email, plan });

  await prisma.user.update({
    where: { id: req.userId! },
    data: {
      subscriptionPlan: plan,
      nowPaymentsPaymentId: payment.token,
    },
  });

  return res.json({
    paymentToken: payment.token,
    paymentUrl: `https://app.paymento.io/gateway?token=${encodeURIComponent(payment.token)}`,
  });
});

billingRouter.get("/status", requireAuth, async (req: AuthedRequest, res) => {
  const u = req.user!;
  res.json({
    premium: isPremium(u),
    subscriptionEndsAt: u.subscriptionEndsAt,
    subscriptionPlan: u.subscriptionPlan,
    trialUsedAt: u.trialPurchasedAt,
    prices: PLAN_PRICES,
    configured: paymentoConfigured(),
  });
});

billingRouter.post("/paymento/ipn", async (req: Request, res: Response) => {
  const raw = typeof req.body === "string" || Buffer.isBuffer(req.body) ? req.body : JSON.stringify(req.body ?? {});
  const sig = String(req.headers["x-hmac-sha256-signature"] ?? req.headers["x-paymento-signature"] ?? "");
  if (!verifyPaymentoCallback(raw, sig)) {
    return res.status(401).send("invalid signature");
  }

  const body = (typeof req.body === "object" ? req.body : JSON.parse(String(req.body))) as any;
  const status = String(body?.paymentLink?.status ?? body?.status ?? body?.payment_status ?? "").toLowerCase();
  const orderId = String(body?.customer?.metadata?.order_id ?? body?.orderId ?? body?.order_id ?? "");
  const token = String(body?.customer?.metadata?.payment_id ?? body?.paymentLink?.id ?? "");

  if (!orderId) return res.json({ ok: true });
  if (!["paid", "approve", "confirmed", "success"].includes(status)) {
    return res.json({ ok: true });
  }

  const verified = await verifyPaymentoOrder(orderId, token);
  if (!verified) return res.status(202).json({ ok: true, verified: false });

  const [userId, plan] = orderId.split(":");
  if (!userId || !Object.hasOwn(PLAN_DAYS, plan)) return res.json({ ok: true });

  const existing = await prisma.user.findUnique({ where: { id: userId } });
  if (!existing) return res.json({ ok: true });

  const ends = extendSubscription(existing.subscriptionEndsAt ?? null, plan as PlanKey);
  await prisma.user.update({
    where: { id: userId },
    data: {
      subscriptionEndsAt: ends,
      subscriptionPlan: plan,
      trialPurchasedAt: plan === "trial" ? new Date() : existing.trialPurchasedAt,
      nowPaymentsPaymentId: token || existing.nowPaymentsPaymentId,
    },
  });
  return res.json({ ok: true });
});

billingRouter.post("/paymento/verify", requireAuth, async (req: AuthedRequest, res) => {
  const orderId = normalizeText(req.body?.orderId || req.body?.order_id);
  const token = normalizeText(req.body?.token || req.body?.paymentToken || req.body?.payment_token);
  if (!orderId) return res.status(400).json({ error: "order_id_required" });
  const ok = await verifyPaymentoOrder(orderId, token || undefined);
  return res.json({ ok });
});
