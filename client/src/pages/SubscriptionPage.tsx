import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Check, Clock3, Shield, Sparkles } from "lucide-react";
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
    accent: "from-amber-200/70 to-orange-100/60 border-amber-200/80",
  },
  {
    plan: "weekly",
    label: "Weekly",
    price: "$5.99",
    term: "7 days",
    badge: "Short run",
    description: "Best for launch weeks, uploads, and fast content sprints.",
    features: ["Thiva AI access", "Analytics access", "Video reports"],
    accent: "from-sky-100/80 to-cyan-50/70 border-sky-100/80",
  },
  {
    plan: "monthly",
    label: "Monthly",
    price: "$19.99",
    term: "30 days",
    badge: "Most popular",
    description: "Balanced plan for creators who publish every week.",
    features: ["Thiva AI access", "Analytics access", "Cached reports"],
    accent: "from-violet-100/80 to-fuchsia-50/70 border-violet-100/80",
  },
  {
    plan: "yearly",
    label: "Yearly",
    price: "$199",
    term: "365 days",
    badge: "Best value",
    description: "Long-term access for serious solo creators.",
    features: ["Thiva AI access", "Analytics access", "Priority report caching"],
    accent: "from-emerald-100/80 to-teal-50/70 border-emerald-100/80",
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
        })
          .then(async (result) => {
            if (result.ok) {
              setNote("Payment confirmed. Premium is now active.");
              await api<Status>("/api/billing/status").then(setStatus);
            }
          })
          .catch(() => setNote("Payment was received, but final confirmation is still syncing."));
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
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-2 sm:px-6 lg:px-8">
      <section className="credb-panel overflow-hidden rounded-[2rem] p-6 sm:p-8 lg:p-10">
        <div className="grid gap-8 lg:grid-cols-[1.1fr_0.9fr] lg:items-end">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-[var(--color-border)] bg-white/70 px-3 py-1 text-[11px] font-medium uppercase tracking-[0.18em] text-slate-600">
              <Sparkles className="h-3.5 w-3.5 text-[var(--color-accent)]" />
              Subscription
            </div>
            <h1 className="mt-5 max-w-2xl text-4xl font-semibold tracking-[-0.04em] text-slate-950 sm:text-5xl">
              Choose the pace that matches your workflow.
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-7 text-slate-600 sm:text-lg">
              Premium expires automatically at the end of the paid window, and you can always see the current end date here. No feature changes, only a calmer presentation.
            </p>
          </div>

          <div className="rounded-[1.5rem] border border-[var(--color-border)] bg-white/70 p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Shield className="h-4 w-4 text-[var(--color-accent)]" />
              Plan status
            </div>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              Billing remains auto-renewing for the selected window and updates immediately after checkout.
            </p>
          </div>
        </div>
      </section>

      {note && <div className="rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900">{note}</div>}

      {me?.premium && status?.subscriptionEndsAt && (
        <div className="credb-panel rounded-[1.75rem] p-5 sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="text-xs font-semibold uppercase tracking-[0.22em] text-[var(--color-muted)]">Active premium</div>
              <p className="mt-2 text-sm leading-6 text-slate-700">
                Ends on{" "}
                <span className="font-medium text-slate-950">
                  {new Date(status.subscriptionEndsAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
                </span>
              </p>
            </div>
            <div className="inline-flex items-center gap-2 rounded-full border border-[var(--color-border)] bg-white/80 px-3 py-2 text-xs font-medium text-slate-700">
              <Clock3 className="h-3.5 w-3.5 text-[var(--color-accent)]" />
              {status.subscriptionPlan ?? "current plan"}
            </div>
          </div>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {plans.map((plan) => {
          const active = status?.subscriptionPlan === plan.plan;
          const trialAlreadyUsed = plan.plan === "trial" && Boolean(status?.trialUsedAt);
          return (
            <div
              key={plan.plan}
              className={`flex h-full flex-col rounded-[1.75rem] border bg-gradient-to-b p-5 shadow-[0_16px_50px_rgba(15,23,42,0.08)] ${plan.accent} ${active ? "ring-2 ring-[var(--color-accent)]/15" : ""}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold uppercase tracking-[0.16em] text-slate-600">{plan.label}</div>
                  <div className="mt-2 text-3xl font-semibold tracking-[-0.03em] text-slate-950">{plan.price}</div>
                </div>
                <span className="rounded-full border border-white/70 bg-white/80 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.22em] text-slate-600">
                  {plan.badge}
                </span>
              </div>

              <div className="mt-2 text-xs font-medium uppercase tracking-[0.16em] text-slate-500">{plan.term}</div>
              <p className="mt-4 text-sm leading-6 text-slate-700">{plan.description}</p>

              <div className="mt-4 space-y-2 border-t border-slate-200/80 pt-4 text-sm text-slate-700">
                {plan.features.map((feature) => (
                  <div key={feature} className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-[var(--color-accent)]" />
                    <span>{feature}</span>
                  </div>
                ))}
              </div>

              <button
                type="button"
                disabled={trialAlreadyUsed}
                onClick={() => void checkout(plan.plan)}
                className="subscription-action mt-5 rounded-full bg-slate-950 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-slate-950/10 transition hover:-translate-y-0.5 hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-white"
              >
                {trialAlreadyUsed ? "Trial already used" : plan.plan === "trial" ? "Start trial" : `Buy ${plan.label.toLowerCase()}`}
              </button>
            </div>
          );
        })}
      </div>

      <div className="credb-panel rounded-[1.75rem] p-5 sm:p-6 text-sm leading-6 text-slate-600">
        <div className="flex items-center gap-2 font-semibold text-slate-950">
          <Shield className="h-4 w-4 text-[var(--color-accent)]" />
          Manual renewal
        </div>
        <p className="mt-2">
          All purchases are non-refundable and expire automatically at the end of the selected period.
        </p>
      </div>
    </div>
  );
}
