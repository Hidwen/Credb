import type { Request, Response } from "express";
import { Router } from "express";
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

function paypalConfigured() {
  return Boolean(env.PAYPAL_CLIENT_ID && env.PAYPAL_CLIENT_SECRET);
}

function paypalApiUrl(path: string) {
  return `${env.PAYPAL_BASE_URL.replace(/\/$/, "")}${path}`;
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

async function getPayPalAccessToken() {
  const creds = Buffer.from(`${env.PAYPAL_CLIENT_ID}:${env.PAYPAL_CLIENT_SECRET}`).toString("base64");
  const res = await fetch(paypalApiUrl("/v1/oauth2/token"), {
    method: "POST",
    headers: {
      Authorization: `Basic ${creds}`,
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: new URLSearchParams({ grant_type: "client_credentials" }),
  });
  if (!res.ok) throw new Error(`paypal_token_failed_${res.status}`);
  const data = (await res.json()) as { access_token?: string };
  if (!data.access_token) throw new Error("paypal_missing_access_token");
  return data.access_token;
}

async function paypalRequest<T>(path: string, init: RequestInit, accessToken?: string) {
  const token = accessToken ?? (await getPayPalAccessToken());
  const res = await fetch(paypalApiUrl(path), {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });
  const text = await res.text();
  let parsed: T | null = null;
  try {
    parsed = text ? (JSON.parse(text) as T) : (null as T | null);
  } catch {
    parsed = null;
  }
  if (!res.ok) {
    throw new Error(`paypal_request_failed_${res.status}:${text.slice(0, 300)}`);
  }
  return parsed as T;
}

async function createPayPalOrder(args: { userId: string; email: string; plan: PlanKey }) {
  const amount = PLAN_PRICES[args.plan].toFixed(2);
  const accessToken = await getPayPalAccessToken();
  const body = {
    intent: "CAPTURE",
    purchase_units: [
      {
        custom_id: args.userId,
        invoice_id: `${args.userId}-${args.plan}-${Date.now()}`,
        description: `CreDB ${args.plan} plan`,
        amount: {
          currency_code: "USD",
          value: amount,
        },
      },
    ],
    application_context: {
      brand_name: "CreDB",
      landing_page: "LOGIN",
      user_action: "PAY_NOW",
      return_url: `${env.CLIENT_ORIGIN.replace(/\/$/, "")}/subscription?success=1`,
      cancel_url: `${env.CLIENT_ORIGIN.replace(/\/$/, "")}/subscription?canceled=1`,
    },
  };
  const order = await paypalRequest<{ id?: string; links?: { rel?: string; href?: string }[] }>(
    "/v2/checkout/orders",
    {
      method: "POST",
      body: JSON.stringify(body),
    },
    accessToken,
  );
  const approve = order.links?.find((l) => l.rel === "approve")?.href;
  if (!order.id || !approve) throw new Error("paypal_missing_order_link");
  return { orderId: order.id, paymentUrl: approve };
}

async function fetchPayPalOrder(orderId: string) {
  return paypalRequest<{
    id?: string;
    status?: string;
    purchase_units?: { custom_id?: string | null; amount?: { currency_code?: string; value?: string } }[];
    payer?: { email_address?: string };
    links?: { rel?: string; href?: string }[];
  }>(`/v2/checkout/orders/${encodeURIComponent(orderId)}`, { method: "GET" });
}

async function capturePayPalOrder(orderId: string) {
  return paypalRequest<{ id?: string; status?: string; purchase_units?: { reference_id?: string }[] }>(
    `/v2/checkout/orders/${encodeURIComponent(orderId)}/capture`,
    { method: "POST", body: JSON.stringify({}) },
  );
}

async function verifyPayPalWebhook(body: Record<string, unknown>, headers: Request["headers"]) {
  if (!env.PAYPAL_WEBHOOK_ID) return false;
  const res = await fetch(paypalApiUrl("/v1/notifications/verify-webhook-signature"), {
    method: "POST",
    headers: {
      Authorization: `Bearer ${await getPayPalAccessToken()}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      auth_algo: String(headers["paypal-auth-algo"] ?? ""),
      cert_url: String(headers["paypal-cert-url"] ?? ""),
      transmission_id: String(headers["paypal-transmission-id"] ?? ""),
      transmission_sig: String(headers["paypal-transmission-sig"] ?? ""),
      transmission_time: String(headers["paypal-transmission-time"] ?? ""),
      webhook_id: env.PAYPAL_WEBHOOK_ID,
      webhook_event: body,
    }),
  });
  if (!res.ok) return false;
  const data = (await res.json()) as { verification_status?: string };
  return String(data.verification_status ?? "").toUpperCase() === "SUCCESS";
}

async function finalizeSubscriptionByOrderId(orderId: string, plan: PlanKey, userId: string) {
  const existing = await prisma.user.findUnique({ where: { id: userId } });
  if (!existing) return false;
  if (existing.subscriptionTxId !== orderId && existing.subscriptionPlan !== plan) {
    return false;
  }
  const ends = extendSubscription(existing.subscriptionEndsAt ?? null, plan);
  await prisma.user.update({
    where: { id: userId },
    data: {
      subscriptionEndsAt: ends,
      subscriptionPlan: plan,
      trialPurchasedAt: plan === "trial" ? existing.trialPurchasedAt ?? new Date() : existing.trialPurchasedAt,
      subscriptionTxId: orderId,
    },
  });
  return true;
}

billingRouter.post("/checkout", requireAuth, async (req: AuthedRequest, res) => {
  if (!paypalConfigured()) return res.status(503).json({ error: "paypal_not_configured" });

  const plan = (req.body?.plan ?? "monthly") as PlanKey;
  if (!Object.hasOwn(PLAN_PRICES, plan)) return res.status(400).json({ error: "invalid_plan" });

  if (plan === "trial" && req.user!.trialPurchasedAt) {
    return res.status(400).json({ error: "trial_already_used" });
  }

  const { orderId, paymentUrl } = await createPayPalOrder({
    userId: req.user!.id,
    email: req.user!.email,
    plan,
  });

  await prisma.user.update({
    where: { id: req.userId! },
    data: {
      subscriptionPlan: plan,
      subscriptionTxId: orderId,
    },
  });

  return res.json({
    paymentUrl,
    paymentToken: orderId,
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
    configured: paypalConfigured(),
  });
});

billingRouter.post("/paypal/capture", requireAuth, async (req: AuthedRequest, res) => {
  if (!paypalConfigured()) return res.status(503).json({ error: "paypal_not_configured" });
  const orderId = normalizeText(req.body?.orderId || req.body?.order_id || req.body?.token);
  if (!orderId) return res.status(400).json({ error: "order_id_required" });

  const user = req.user!;
  if (user.subscriptionTxId && user.subscriptionTxId !== orderId) {
    return res.status(403).json({ error: "order_mismatch" });
  }

  const order = await fetchPayPalOrder(orderId);
  const plan = (user.subscriptionPlan ?? "monthly") as PlanKey;
  const expected = PLAN_PRICES[plan].toFixed(2);
  const amount = order.purchase_units?.[0]?.amount?.value;
  const currency = order.purchase_units?.[0]?.amount?.currency_code;
  const customId = order.purchase_units?.[0]?.custom_id;

  if (currency !== "USD" || amount !== expected || customId !== user.id) {
    return res.status(400).json({ error: "order_amount_mismatch" });
  }

  if (String(order.status ?? "").toUpperCase() !== "APPROVED" && String(order.status ?? "").toUpperCase() !== "COMPLETED") {
    return res.status(400).json({ error: "order_not_approved" });
  }

  const capture = await capturePayPalOrder(orderId);
  if (String(capture.status ?? "").toUpperCase() !== "COMPLETED") {
    return res.status(202).json({ ok: false, status: capture.status ?? "unknown" });
  }

  const ok = await finalizeSubscriptionByOrderId(orderId, plan, user.id);
  return res.json({ ok });
});

billingRouter.post("/paypal/webhook", async (req: Request, res: Response) => {
  const event = req.body as Record<string, unknown>;
  const verified = await verifyPayPalWebhook(event, req.headers);
  if (!verified) return res.status(401).send("invalid signature");

  const eventType = String(event?.event_type ?? "");
  const resource = (event?.resource ?? {}) as Record<string, unknown>;
  const relatedIds = ((resource?.supplementary_data as Record<string, unknown> | undefined)?.related_ids ?? {}) as Record<string, unknown>;
  const orderId =
    String(relatedIds.order_id ?? "") ||
    String(resource?.id ?? "");

  if (!orderId) return res.json({ ok: true });

  if (!["CHECKOUT.ORDER.APPROVED", "PAYMENT.CAPTURE.COMPLETED", "CHECKOUT.ORDER.COMPLETED"].includes(eventType)) {
    return res.json({ ok: true });
  }

  const order = await fetchPayPalOrder(orderId);
  const userId = String(order.purchase_units?.[0]?.custom_id ?? "");
  if (!userId) return res.json({ ok: true });

  const user = await prisma.user.findUnique({ where: { id: userId } });
  const plan = user?.subscriptionPlan as PlanKey | null | undefined;
  if (!user || !plan || !Object.hasOwn(PLAN_DAYS, plan)) return res.json({ ok: true });

  const amount = order.purchase_units?.[0]?.amount?.value;
  if (amount !== PLAN_PRICES[plan].toFixed(2)) return res.json({ ok: true });
  const captureStatus = String((resource?.status ?? order.status ?? "")).toUpperCase();
  if (!["COMPLETED", "APPROVED"].includes(captureStatus)) return res.json({ ok: true });

  await finalizeSubscriptionByOrderId(orderId, plan, userId);
  return res.json({ ok: true });
});

billingRouter.post("/paypal/verify", requireAuth, async (req: AuthedRequest, res) => {
  const orderId = normalizeText(req.body?.orderId || req.body?.order_id || req.body?.token);
  if (!orderId) return res.status(400).json({ error: "order_id_required" });
  const order = await fetchPayPalOrder(orderId);
  return res.json({
    ok: String(order.status ?? "").toUpperCase() === "COMPLETED",
    status: order.status ?? null,
  });
});
