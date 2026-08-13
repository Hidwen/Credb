import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Check, Shield, Clock3 } from "lucide-react";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";

type Status = {
  premium: boolean;
  subscriptionEndsAt: string | null;
  prices: { trial: number; weekly: number; monthly: number; yearly: number };
  subscriptionPlan?: string | null;
  trialUsedAt?: string | null;
};

const plans = [
  {
    plan: "trial",
    label: "Trial",
    price: "$1",
    term: "2 days",
    badge: "One-time only",
    description: "A short starter pass for testing Thiva and premium tools.",
    features: ["Thiva AI access", "Analytics access", "Channel reports"],
    accent: "from-amber-400/20 to-orange-400/10 border-amber-400/30",
  },
  {
    plan: "weekly",
    label: "Weekly",
    price: "$5.99",
    term: "7 days",
    badge: "Short run",
    description: "Best for launch weeks, uploads, and fast content sprints.",
    features: ["Thiva AI access", "Analytics access", "Video reports"],
    accent: "from-cyan-400/20 to-sky-400/10 border-cyan-400/30",
  },
  {
    plan: "monthly",
    label: "Monthly",
    price: "$19.99",
    term: "30 days",
    badge: "Most popular",
    description: "Balanced plan for creators who publish every week.",
    features: ["Thiva AI access", "Analytics access", "Cached reports"],
    accent: "from-violet-400/20 to-fuchsia-400/10 border-violet-400/30",
  },
  {
    plan: "yearly",
    label: "Yearly",
    price: "$199",
    term: "365 days",
    badge: "Best value",
    description: "Long-term access for serious solo creators.",
    features: ["Thiva AI access", "Analytics access", "Priority report caching"],
    accent: "from-emerald-400/20 to-teal-400/10 border-emerald-400/30",
  },
] as const;

export function SubscriptionPage() {
  const { me } = useAuth();
  const [params] = useSearchParams();
  const [status, setStatus] = useState<Status | null>(null);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    void api<Status>("/api/billing/status").then(setStatus);
    if (params.get("paypal") === "return" || params.get("success")) {
      setNote("Payment approved. We are finalizing your subscription now.");
      const orderId = params.get("token") || params.get("orderId") || params.get("paypalOrderId");
      if (orderId) {
        void api<{ ok: boolean; plan?: string; endsAt?: string }>("/api/billing/paypal/finalize", {
          method: "POST",
          json: { orderId },
        }).then(async (result) => {
          if (result.ok) {
            setNote("Payment confirmed. Premium is now active.");
            await api<Status>("/api/billing/status").then(setStatus);
          }
        }).catch(() => setNote("Payment was received, but final confirmation is still syncing."));
      }
    }
    if (params.get("canceled")) setNote("Checkout canceled.");
    if (params.get("reason") === "thiva") setNote("Thiva is included with Premium.");
  }, [params]);

  async function checkout(plan: "trial" | "weekly" | "monthly" | "yearly") {
    const r = await api<{ approvalUrl: string | null }>("/api/billing/checkout", {
      method: "POST",
      json: { plan },
    });
    if (r.approvalUrl) window.location.href = r.approvalUrl;
    else setNote("Payment checkout could not start.");
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-2 sm:px-0">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold text-white">Subscription</h1>
        <p className="max-w-3xl text-sm leading-relaxed text-slate-400">
          Choose a PayPal subscription plan that fits your workflow. Premium expires automatically at the end of the paid window, and you can see the expiry date here anytime.
        </p>
      </div>

      {note && <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-4 py-3 text-sm text-cyan-50">{note}</div>}

      {me?.premium && status?.subscriptionEndsAt && (
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 sm:p-6 text-sm text-emerald-50">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wide text-emerald-200/80">Active premium</div>
              <p className="mt-2 text-slate-100">
                Ends on{" "}
                <span className="font-mono text-white">
                  {new Date(status.subscriptionEndsAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
                </span>
              </p>
            </div>
            <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-2 text-xs text-emerald-100">
              <Clock3 className="h-3.5 w-3.5" />
              {status.subscriptionPlan ?? "current plan"}
            </div>
          </div>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {plans.map((plan) => {
          const active = status?.subscriptionPlan === plan.plan;
          const trialAlreadyUsed = plan.plan === "trial" && Boolean(status?.trialUsedAt);
          return (
            <div
              key={plan.plan}
              className={`flex h-full flex-col rounded-2xl border bg-gradient-to-b p-5 shadow-lg ${plan.accent} ${active ? "ring-2 ring-white/10" : ""}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold uppercase tracking-wide text-slate-200">{plan.label}</div>
                  <div className="mt-2 text-3xl font-semibold text-white">{plan.price}</div>
                </div>
                <span className="rounded-full border border-white/10 bg-black/20 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-300">
                  {plan.badge}
                </span>
              </div>

              <div className="mt-2 text-xs text-slate-400">{plan.term}</div>
              <p className="mt-4 text-sm leading-relaxed text-slate-300">{plan.description}</p>

              <div className="mt-4 space-y-2 border-t border-white/5 pt-4 text-sm text-slate-200">
                {plan.features.map((feature) => (
                  <div key={feature} className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-cyan-300" />
                    <span>{feature}</span>
                  </div>
                ))}
              </div>

              <button
                type="button"
                disabled={trialAlreadyUsed}
                onClick={() => void checkout(plan.plan)}
                className="mt-5 rounded-xl bg-white/90 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-white disabled:cursor-not-allowed disabled:bg-white/30 disabled:text-slate-500"
              >
                {trialAlreadyUsed ? "Trial already used" : plan.plan === "trial" ? "Start trial" : `Buy ${plan.label.toLowerCase()}`}
              </button>
            </div>
          );
        })}
      </div>

      <div className="rounded-2xl border border-white/10 bg-[var(--color-surface)]/60 p-4 sm:p-5 text-sm text-slate-300">
        <div className="flex items-center gap-2 font-semibold text-white">
          <Shield className="h-4 w-4 text-cyan-300" />
          Manual renewal
        </div>
        <p className="mt-2 leading-relaxed">
          All purchases are non-refundable and expire automatically at the end of the selected period. PayPal approval only starts the checkout; premium is granted after the server verifies and captures the order.
        </p>
      </div>
    </div>
  );
}
