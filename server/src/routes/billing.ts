import type { Request, Response } from "express";
import { Router } from "express";
import crypto from "crypto";
import { env } from "../config.js";
import { requireAuth, isPremium, type AuthedRequest } from "../middleware/auth.js";
import { prisma } from "../db.js";

export const billingRouter = Router();

type PlanKey = "trial" | "weekly" | "monthly" | "yearly";
type PlanConfig = { days: number; price: number; label: string };
type PayPalOrderResponse = {
  id: string;
  status?: string;
  links?: Array<{ href: string; rel: string; method?: string }>;
  purchase_units?: Array<{
    amount?: { currency_code?: string; value?: string };
    custom_id?: string | null;
  }>;
};

const PLAN_CONFIG: Record<PlanKey, PlanConfig> = {
  trial: { days: 2, price: env.PRICE_TRIAL_USD, label: "Trial" },
  weekly: { days: 7, price: env.PRICE_WEEKLY_USD, label: "Weekly" },
  monthly: { days: 30, price: env.PRICE_MONTHLY_USD, label: "Monthly" },
  yearly: { days: 365, price: env.PRICE_YEARLY_USD, label: "Yearly" },
};

const BILLING_PREFIX = "paypal";

function paypalConfigured() {
  return Boolean(env.PAYPAL_CLIENT_ID && env.PAYPAL_CLIENT_SECRET);
}

function paypalBaseUrl() {
  return process.env.NODE_ENV === "production" ? env.PAYPAL_BASE_URL : env.PAYPAL_SANDBOX_BASE_URL;
}

function defaultReturnUrl() {
  return env.PAYPAL_RETURN_URL ?? `${env.CLIENT_ORIGIN.replace(/\/$/, "")}/subscription?paypal=return`;
}

function defaultCancelUrl() {
  return env.PAYPAL_CANCEL_URL ?? `${env.CLIENT_ORIGIN.replace(/\/$/, "")}/subscription?canceled=1`;
}

function extendSubscription(current: Date | null, plan: PlanKey) {
  const now = Date.now();
  const base = current?.getTime() && current.getTime() > now ? current.getTime() : now;
  return new Date(base + PLAN_CONFIG[plan].days * 86400000);
}

function normalizeText(v: unknown): string {
  if (Array.isArray(v)) return v.map(normalizeText).filter(Boolean).join(" ");
  if (v == null) return "";
  return String(v);
}

function parsePlan(raw: unknown): PlanKey | null {
  if (typeof raw !== "string") return null;
  return Object.hasOwn(PLAN_CONFIG, raw) ? (raw as PlanKey) : null;
}

function buildPendingTx(orderId: string, plan: PlanKey, amount: number) {
  return `${BILLING_PREFIX}:pending:${orderId}:${plan}:${amount.toFixed(2)}`;
}

function parsePendingTx(value: string | null | undefined) {
  if (!value?.startsWith(`${BILLING_PREFIX}:pending:`)) return null;
  const [, , orderId, plan, amount] = value.split(":");
  if (!orderId || !plan || !amount) return null;
  if (!Object.hasOwn(PLAN_CONFIG, plan)) return null;
  return { orderId, plan: plan as PlanKey, amount };
}

async function getPayPalAccessToken() {
  const res = await fetch(`${paypalBaseUrl()}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${env.PAYPAL_CLIENT_ID}:${env.PAYPAL_CLIENT_SECRET}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`paypal_token_failed_${res.status}:${text.slice(0, 200)}`);
  }
  const data = (await res.json()) as { access_token?: string };
  if (!data.access_token) throw new Error("paypal_missing_access_token");
  return data.access_token;
}

async function paypalFetch(path: string, init: RequestInit = {}) {
  const token = await getPayPalAccessToken();
  return fetch(`${paypalBaseUrl()}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });
}

async function createPayPalOrder(args: { userId: string; email: string; plan: PlanKey }) {
  const plan = PLAN_CONFIG[args.plan];
  const res = await paypalFetch("/v2/checkout/orders", {
    method: "POST",
    headers: {
      "PayPal-Request-Id": crypto.randomUUID(),
    },
    body: JSON.stringify({
      intent: "CAPTURE",
      purchase_units: [
        {
          reference_id: args.plan,
          description: `${plan.label} subscription for CreDB`,
          custom_id: `${args.userId}:${args.plan}`,
          amount: {
            currency_code: "USD",
            value: plan.price.toFixed(2),
          },
        },
      ],
      application_context: {
        brand_name: "CreDB",
        landing_page: "LOGIN",
        user_action: "PAY_NOW",
        return_url: defaultReturnUrl(),
        cancel_url: defaultCancelUrl(),
      },
    }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`paypal_create_order_failed_${res.status}:${text.slice(0, 300)}`);
  }
  return (await res.json()) as PayPalOrderResponse;
}

async function getPayPalOrder(orderId: string) {
  const res = await paypalFetch(`/v2/checkout/orders/${encodeURIComponent(orderId)}`, { method: "GET" });
  if (!res.ok) return null;
  return (await res.json()) as PayPalOrderResponse;
}

async function capturePayPalOrder(orderId: string) {
  const res = await paypalFetch(`/v2/checkout/orders/${encodeURIComponent(orderId)}/capture`, {
    method: "POST",
    headers: { "PayPal-Request-Id": crypto.randomUUID() },
    body: JSON.stringify({}),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`paypal_capture_failed_${res.status}:${text.slice(0, 300)}`);
  }
  return await res.json();
}

function isCompletedStatus(status: string | undefined) {
  const s = String(status ?? "").toLowerCase();
  return ["completed", "approved", "captured", "succeeded", "success"].includes(s);
}

async function verifyWebhookSignature(req: Request, body: unknown) {
  if (!env.PAYPAL_WEBHOOK_ID) return false;
  const headers = req.headers;
  const payload = {
    auth_algo: String(headers["paypal-auth-algo"] ?? ""),
    cert_url: String(headers["paypal-cert-url"] ?? ""),
    transmission_id: String(headers["paypal-transmission-id"] ?? ""),
    transmission_sig: String(headers["paypal-transmission-sig"] ?? ""),
    transmission_time: String(headers["paypal-transmission-time"] ?? ""),
    webhook_id: env.PAYPAL_WEBHOOK_ID,
    webhook_event: body,
  };
  if (!payload.auth_algo || !payload.cert_url || !payload.transmission_id || !payload.transmission_sig || !payload.transmission_time) {
    return false;
  }
  const res = await paypalFetch("/v1/notifications/verify-webhook-signature", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  if (!res.ok) return false;
  const data = (await res.json()) as { verification_status?: string };
  return String(data.verification_status ?? "").toUpperCase() === "SUCCESS";
}

async function finalizePaidOrder(orderId: string) {
  const order = await getPayPalOrder(orderId);
  if (!order) return { ok: false as const, reason: "order_not_found" };
  if (!isCompletedStatus(order.status)) {
    const captured = await capturePayPalOrder(orderId).catch(() => null);
    if (!captured) return { ok: false as const, reason: "capture_failed" };
  }

  const latest = await getPayPalOrder(orderId);
  const purchase = latest?.purchase_units?.[0];
  const custom = purchase?.custom_id ?? null;
  const [userId, planRaw] = String(custom ?? "").split(":");
  const plan = parsePlan(planRaw);
  if (!userId || !plan) return { ok: false as const, reason: "invalid_custom_id" };

  const expected = PLAN_CONFIG[plan].price.toFixed(2);
  if (purchase?.amount?.currency_code !== "USD" || purchase?.amount?.value !== expected) {
    return { ok: false as const, reason: "amount_mismatch" };
  }

  const existing = await prisma.user.findUnique({ where: { id: userId } });
  if (!existing) return { ok: false as const, reason: "user_not_found" };

  const pending = parsePendingTx(existing.subscriptionTxId);
  if (!pending || pending.orderId !== orderId || pending.plan !== plan || pending.amount !== expected) {
    return { ok: false as const, reason: "pending_order_mismatch" };
  }

  const ends = extendSubscription(existing.subscriptionEndsAt ?? null, plan);
  await prisma.user.update({
    where: { id: userId },
    data: {
      subscriptionEndsAt: ends,
      subscriptionPlan: plan,
      trialPurchasedAt: plan === "trial" ? new Date() : existing.trialPurchasedAt,
      subscriptionTxId: `${BILLING_PREFIX}:captured:${orderId}:${plan}:${expected}`,
      nowPaymentsPaymentId: orderId,
    },
  });

  return { ok: true as const, userId, plan, endsAt: ends.toISOString() };
}

billingRouter.post("/checkout", requireAuth, async (req: AuthedRequest, res) => {
  if (!paypalConfigured()) return res.status(503).json({ error: "paypal_not_configured" });

  const plan = parsePlan(req.body?.plan);
  if (!plan) return res.status(400).json({ error: "invalid_plan" });

  if (plan === "trial" && req.user?.trialPurchasedAt) {
    return res.status(400).json({ error: "trial_already_used" });
  }

  const order = await createPayPalOrder({ userId: req.user!.id, email: req.user!.email, plan });
  const orderId = order.id;
  const approvalUrl = order.links?.find((link) => link.rel === "approve" || link.rel === "payer-action")?.href ?? null;
  if (!approvalUrl) return res.status(502).json({ error: "paypal_missing_approval_url" });

  await prisma.user.update({
    where: { id: req.userId! },
    data: {
      subscriptionPlan: plan,
      subscriptionTxId: buildPendingTx(orderId, plan, PLAN_CONFIG[plan].price),
    },
  });

  return res.json({
    orderId,
    approvalUrl,
  });
});

billingRouter.get("/status", requireAuth, async (req: AuthedRequest, res) => {
  const u = req.user!;
  res.json({
    premium: isPremium(u),
    subscriptionEndsAt: u.subscriptionEndsAt,
    subscriptionPlan: u.subscriptionPlan,
    trialUsedAt: u.trialPurchasedAt,
    prices: Object.fromEntries(Object.entries(PLAN_CONFIG).map(([k, v]) => [k, v.price])),
    configured: paypalConfigured(),
  });
});

billingRouter.post("/paypal/finalize", requireAuth, async (req: AuthedRequest, res) => {
  if (!paypalConfigured()) return res.status(503).json({ error: "paypal_not_configured" });
  const orderId = normalizeText(req.body?.orderId || req.body?.token || req.body?.paypalOrderId);
  if (!orderId) return res.status(400).json({ error: "order_id_required" });

  const pending = parsePendingTx(req.user!.subscriptionTxId);
  if (!pending || pending.orderId !== orderId) {
    return res.status(400).json({ error: "order_not_pending" });
  }

  const result = await finalizePaidOrder(orderId);
  if (!result.ok) return res.status(409).json({ error: result.reason });
  return res.json(result);
});

billingRouter.post("/paypal/webhook", async (req: Request, res: Response) => {
  const body = req.body;
  const valid = await verifyWebhookSignature(req, body).catch(() => false);
  if (!valid) return res.status(401).send("invalid signature");

  const eventType = String((body as any)?.event_type ?? "").toUpperCase();
  const resource = (body as any)?.resource ?? {};
  const orderId = String(resource?.supplementary_data?.related_ids?.order_id ?? resource?.custom_id?.split(":")?.[0] ?? "");

  if (!orderId) return res.json({ ok: true });
  if (!["PAYMENT.CAPTURE.COMPLETED", "CHECKOUT.ORDER.APPROVED"].includes(eventType)) {
    return res.json({ ok: true });
  }

  await finalizePaidOrder(orderId).catch(() => null);
  return res.json({ ok: true });
});

billingRouter.post("/paypal/verify", requireAuth, async (req: AuthedRequest, res) => {
  const orderId = normalizeText(req.body?.orderId || req.body?.order_id || req.body?.paypalOrderId);
  if (!orderId) return res.status(400).json({ error: "order_id_required" });
  const order = await getPayPalOrder(orderId);
  return res.json({
    ok: Boolean(order && isCompletedStatus(order.status)),
    status: order?.status ?? null,
  });
});
