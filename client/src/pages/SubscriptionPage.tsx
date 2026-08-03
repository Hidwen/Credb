import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";

type Status = {
  premium: boolean;
  subscriptionEndsAt: string | null;
  prices: { trial: number; weekly: number; monthly: number; yearly: number };
  subscriptionPlan?: string | null;
  trialUsedAt?: string | null;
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
        "Payment received. Please wait for few seconds to activate the Premium.",
      );
    if (params.get("canceled")) setNote("Checkout canceled.");
    if (params.get("reason") === "thiva") setNote("Thiva is included with Premium.");
  }, [params]);

  async function checkout(plan: "trial" | "weekly" | "monthly" | "yearly") {
    const r = await api<{ paymentUrl: string | null; paymentId?: string | null }>("/api/billing/checkout", { method: "POST", json: { plan } });
    if (r.paymentUrl) window.location.href = r.paymentUrl;
    else setNote("NowPayments checkout could not start.");
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-white">Subscription</h1>
        <p className="mt-1 text-sm text-slate-400">
          Your subscription has been recorded and it will expire according to the plan you purchased. You can renew your subscription at any time.
          And Credb doesnt charge automatically, you will be notified before your subscription expires.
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
            . When the period ends, Premium features will be disabled. You can renew your subscription at any time.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {[
            { plan: "trial", label: "Trial", price: status?.prices.trial ?? 1, time: "2 days", note: "One-time lifetime starter access.", accent: "border-amber-400/25 bg-amber-400/10", cta: "Start trial" },
            { plan: "weekly", label: "Weekly", price: status?.prices.weekly ?? 5.99, time: "7 days", note: "For short campaigns and launches.", accent: "border-cyan-500/25 bg-cyan-500/10", cta: "Buy weekly" },
            { plan: "monthly", label: "Monthly", price: status?.prices.monthly ?? 19.99, time: "30 days", note: "Best balance of Thiva, analytics, and reports.", accent: "border-violet-500/25 bg-violet-500/10", cta: "Buy monthly" },
            { plan: "yearly", label: "Yearly", price: status?.prices.yearly ?? 199, time: "365 days", note: "Full creator stack with the best value per day.", accent: "border-emerald-500/25 bg-emerald-500/10", cta: "Buy yearly" },
          ].map((p) => (
            <div key={p.plan} className={`flex flex-col rounded-2xl border p-6 ${p.accent}`}>
              <div className="text-xs uppercase tracking-wide text-slate-300">{p.label}</div>
              <div className="mt-2 text-3xl font-semibold text-white">${p.price}</div>
              <div className="mt-1 text-xs text-slate-400">{p.time}</div>
              <ul className="mt-4 space-y-2 text-sm text-slate-300">
                <li>Premium Thiva access</li>
                <li>Analytics and reports access</li>
                <li>Subscription expires automatically</li>
              </ul>
              <p className="mt-3 flex-1 text-sm text-slate-400">{p.note}</p>
              <button
                type="button"
                onClick={() => void checkout(p.plan as any)}
                className="mt-4 rounded-xl bg-white/90 py-2.5 text-sm font-semibold text-slate-950"
              >
                {p.cta}
              </button>
            </div>
          ))}
        </div>
      )}

    </div>
  );
}
