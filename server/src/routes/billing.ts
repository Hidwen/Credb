import type { Request, Response } from "express";
import { Router } from "express";
import Stripe from "stripe";
import { env } from "../config.js";
import { requireAuth, isPremium, type AuthedRequest } from "../middleware/auth.js";
import { prisma } from "../db.js";

export const billingRouter = Router();

export async function handleStripeWebhook(req: Request, res: Response) {
  const s = stripe();
  if (!s || !env.STRIPE_WEBHOOK_SECRET) return res.status(503).send("not configured");
  const sig = req.headers["stripe-signature"];
  const raw = req.body;
  if (!sig || (typeof raw !== "string" && !Buffer.isBuffer(raw))) {
    return res.status(400).send("bad request");
  }
  let event: Stripe.Event;
  try {
    event = s.webhooks.constructEvent(raw, sig, env.STRIPE_WEBHOOK_SECRET);
  } catch {
    return res.status(400).send("invalid signature");
  }

  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;
    const userId = session.metadata?.userId;
    const tier = session.metadata?.tier;
    if (userId && session.mode === "payment" && (tier === "monthly" || tier === "yearly")) {
      const user = await prisma.user.findUnique({ where: { id: userId } });
      if (user) {
        const now = Date.now();
        const currentEnd = user.subscriptionEndsAt?.getTime() ?? 0;
        const base = currentEnd > now ? currentEnd : now;
        const days = tier === "yearly" ? 365 : 30;
        const ends = new Date(base + days * 86400000);
        await prisma.user.update({
          where: { id: userId },
          data: { subscriptionEndsAt: ends },
        });
        console.info("[billing] premium extended", { userId, ends });
      }
    }
  }

  res.json({ received: true });
}

function stripe() {
  if (!env.STRIPE_SECRET_KEY) return null;
  return new Stripe(env.STRIPE_SECRET_KEY);
}

billingRouter.post("/checkout", requireAuth, async (req: AuthedRequest, res) => {
  const s = stripe();
  if (!s) return res.status(503).json({ error: "stripe_not_configured" });
  const mode = req.body?.mode === "yearly" ? "yearly" : "monthly";

  let customerId = req.user!.stripeCustomerId;
  if (!customerId) {
    const c = await s.customers.create({ email: req.user!.email, metadata: { userId: req.user!.id } });
    customerId = c.id;
    await prisma.user.update({ where: { id: req.user!.id }, data: { stripeCustomerId: customerId } });
  }

  const monthlyAmount = 1100;
  const yearlyAmount = 12000;
  const usePriceId = mode === "yearly" ? env.STRIPE_PRICE_YEARLY : env.STRIPE_PRICE_MONTHLY;

  const session = await s.checkout.sessions.create({
    mode: "payment",
    customer: customerId,
    line_items: usePriceId
      ? [{ price: usePriceId, quantity: 1 }]
      : [
          {
            price_data: {
              currency: "usd",
              product_data: {
                name: mode === "yearly" ? "CreDB Premium — 12 months" : "CreDB Premium — 30 days",
                metadata: { app: "creadb" },
              },
              unit_amount: mode === "yearly" ? yearlyAmount : monthlyAmount,
            },
            quantity: 1,
          },
        ],
    success_url: `${env.CLIENT_ORIGIN}/subscription?success=1`,
    cancel_url: `${env.CLIENT_ORIGIN}/subscription?canceled=1`,
    metadata: { userId: req.user!.id, tier: mode },
    payment_intent_data: {
      metadata: { userId: req.user!.id, tier: mode },
    },
  });
  res.json({ url: session.url });
});

billingRouter.get("/status", requireAuth, async (req: AuthedRequest, res) => {
  const u = req.user!;
  res.json({
    premium: isPremium(u),
    subscriptionEndsAt: u.subscriptionEndsAt,
    prices: { monthlyUsd: 11, yearlyUsd: 120 },
  });
});
