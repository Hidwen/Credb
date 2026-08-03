import type { Request, Response } from "express";
import { Router } from "express";
import crypto from "crypto";
import { env } from "../config.js";
import { requireAuth, isPremium, type AuthedRequest } from "../middleware/auth.js";
import { prisma } from "../db.js";

export const billingRouter = Router();

type PlanKey = "trial" | "weekly" | "monthly" | "yearly";

const PLAN_DAYS: Record<PlanKey, number> = {
  trial: 2,
  weekly: 7,
  monthly: 30,
  yearly: 365,
};

const PLAN_PRICES: Record<PlanKey, number> = {
  trial: env.PRICE_TRIAL_USD,
  weekly: env.PRICE_WEEKLY_USD,
  monthly: env.PRICE_MONTHLY_USD,
  yearly: env.PRICE_YEARLY_USD,
};

function nowPaymentsConfigured() {
  return Boolean(env.NOWPAYMENTS_API_KEY);
}

function getIpnUrl() {
  return `${env.CLIENT_ORIGIN.replace(/\/$/, "")}/api/billing/nowpayments/ipn`;
}

function extendPremiumFromPlan(current: Date | null, plan: PlanKey) {
  const now = Date.now();
  const base = current?.getTime() && current.getTime() > now ? current.getTime() : now;
  return new Date(base + PLAN_DAYS[plan] * 86400000);
}

async function createNowPaymentsPayment(args: { userId: string; email: string; plan: PlanKey }) {
  const res = await fetch(env.NOWPAYMENTS_PAY_URL, {
    method: "POST",
    headers: {
      "x-api-key": env.NOWPAYMENTS_API_KEY!,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      price_amount: PLAN_PRICES[args.plan],
      price_currency: "usd",
      pay_currency: "btc",
      order_id: `${args.userId}:${args.plan}:${Date.now()}`,
      order_description: `CreDB ${args.plan} subscription for ${args.email}`,
      ipn_callback_url: getIpnUrl(),
    }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`nowpayments_http_${res.status}: ${text.slice(0, 400)}`);
  }
  return (await res.json()) as { payment_id?: string; payment_status?: string; pay_address?: string; pay_amount?: string; pay_currency?: string; payment_url?: string; invoice_url?: string };
}

function verifyNowPaymentsSignature(raw: string | Buffer, signature: string | undefined) {
  if (!env.NOWPAYMENTS_IPN_SECRET) return true;
  if (!signature) return false;
  const expected = crypto.createHmac("sha512", env.NOWPAYMENTS_IPN_SECRET).update(raw).digest("hex");
  return expected === signature;
}

billingRouter.post("/checkout", requireAuth, async (req: AuthedRequest, res) => {
  if (!nowPaymentsConfigured()) return res.status(503).json({ error: "nowpayments_not_configured" });
  const plan = (req.body?.plan ?? "monthly") as PlanKey;
  if (!Object.hasOwn(PLAN_PRICES, plan)) return res.status(400).json({ error: "invalid_plan" });

  if (plan === "trial") {
    const user = req.user!;
    if (user.trialPurchasedAt) return res.status(400).json({ error: "trial_already_used" });
  }

  const payment = await createNowPaymentsPayment({
    userId: req.user!.id,
    email: req.user!.email,
    plan,
  });

  await prisma.user.update({
    where: { id: req.userId! },
    data: {
      nowPaymentsPaymentId: String(payment.payment_id ?? ""),
      subscriptionPlan: plan,
    },
  });

  return res.json({
    paymentId: payment.payment_id ?? null,
    paymentUrl: payment.payment_url ?? payment.invoice_url ?? null,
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
    configured: nowPaymentsConfigured(),
  });
});

billingRouter.post("/nowpayments/ipn", async (req: Request, res: Response) => {
  const raw = typeof req.body === "string" || Buffer.isBuffer(req.body) ? req.body : JSON.stringify(req.body ?? {});
  const sig = String(req.headers["x-nowpayments-sig"] ?? req.headers["x-nowpayments-signature"] ?? "");
  if (!verifyNowPaymentsSignature(raw, sig || undefined)) {
    return res.status(401).send("invalid signature");
  }

  const body = (typeof req.body === "object" ? req.body : JSON.parse(String(req.body))) as {
    payment_id?: string | number;
    order_id?: string;
    payment_status?: string;
  };
  const status = String(body.payment_status ?? "").toLowerCase();
  if (!["finished", "confirmed", "sending", "partially_paid"].includes(status)) {
    return res.json({ ok: true });
  }

  const [userId, plan] = String(body.order_id ?? "").split(":");
  if (!userId || !Object.hasOwn(PLAN_DAYS, plan)) return res.json({ ok: true });

  const existing = await prisma.user.findUnique({ where: { id: userId } });
  if (!existing) return res.json({ ok: true });
  const ends = extendPremiumFromPlan(existing.subscriptionEndsAt ?? null, plan as PlanKey);
  await prisma.user.update({
    where: { id: userId },
    data: {
      subscriptionEndsAt: ends,
      subscriptionPlan: plan,
      nowPaymentsPaymentId: String(body.payment_id ?? existing.nowPaymentsPaymentId ?? ""),
      trialPurchasedAt: plan === "trial" ? new Date() : existing.trialPurchasedAt,
    },
  });
  return res.json({ ok: true });
});
