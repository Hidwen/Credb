import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";

type Status = {
  premium: boolean;
  subscriptionEndsAt: string | null;
  prices: { monthlyUsd: number; yearlyUsd: number };
};

export function SubscriptionPage() {
  const { me } = useAuth();
  const [params] = useSearchParams();
  const [status, setStatus] = useState<Status | null>(null);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    void api<Status>("/api/billing/status").then(setStatus);
    if (params.get("success"))
      setNote(
        "Payment received. Premium activates when Stripe sends checkout.session.completed to your webhook (see ENV_KEYS.md).",
      );
    if (params.get("canceled")) setNote("Checkout canceled.");
    if (params.get("reason") === "thiva") setNote("Thiva is included with Premium.");
  }, [params]);

  async function checkout(mode: "monthly" | "yearly") {
    const r = await api<{ url: string | null }>("/api/billing/checkout", { method: "POST", json: { mode } });
    if (r.url) window.location.href = r.url;
    else setNote("Stripe checkout could not start. Verify STRIPE_SECRET_KEY and price IDs in server/.env.");
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-white">Subscription</h1>
        <p className="mt-1 text-sm text-slate-400">
          Time-based access. Renewals are manual — Stripe will not auto-charge unless you enable that in the Dashboard
          later. Expiry is enforced using server clock and webhook updates.
        </p>
      </div>
      {note && <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-4 py-3 text-sm text-cyan-50">{note}</div>}

      {me?.premium && status?.subscriptionEndsAt ? (
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-6 text-sm text-emerald-50">
          <div className="text-xs font-semibold uppercase tracking-wide text-emerald-200/80">Active premium</div>
          <p className="mt-2 text-slate-100">
            Renews until{" "}
            <span className="font-mono text-white">
              {new Date(status.subscriptionEndsAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
            </span>
            . When the period ends, premium routes return 402 until you purchase again.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="flex flex-col rounded-2xl border border-white/10 bg-[var(--color-surface)]/70 p-6">
            <div className="text-xs uppercase tracking-wide text-slate-500">Monthly</div>
            <div className="mt-2 text-3xl font-semibold text-white">${status?.prices.monthlyUsd ?? 11}</div>
            <p className="mt-3 flex-1 text-sm text-slate-400">Thiva, analysis, reports, deep video intelligence.</p>
            <button
              type="button"
              onClick={() => void checkout("monthly")}
              className="mt-4 rounded-xl bg-cyan-400 py-2.5 text-sm font-semibold text-slate-950"
            >
              Checkout monthly
            </button>
          </div>
          <div className="flex flex-col rounded-2xl border border-cyan-500/30 bg-gradient-to-b from-cyan-500/10 to-transparent p-6">
            <div className="text-xs uppercase tracking-wide text-cyan-200/80">Yearly</div>
            <div className="mt-2 text-3xl font-semibold text-white">${status?.prices.yearlyUsd ?? 120}</div>
            <p className="mt-3 flex-1 text-sm text-slate-300">Best for committed creators publishing weekly.</p>
            <button
              type="button"
              onClick={() => void checkout("yearly")}
              className="mt-4 rounded-xl bg-white py-2.5 text-sm font-semibold text-slate-900"
            >
              Checkout yearly
            </button>
          </div>
        </div>
      )}

      <div className="rounded-2xl border border-white/10 bg-black/20 p-5 text-xs leading-relaxed text-slate-500">
        Configure Stripe CLI or Dashboard webhooks pointing to{" "}
        <code className="font-mono text-cyan-200">/api/billing/webhook</code> with signing secret in{" "}
        <code className="font-mono text-cyan-200">STRIPE_WEBHOOK_SECRET</code>. See ENV_KEYS.md.
      </div>
    </div>
  );
}
