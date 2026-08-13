import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ArrowRight, ShieldCheck, Sparkles, Video } from "lucide-react";
import { useAuth } from "../lib/auth";

export function LoginPage() {
  const { me, loading } = useAuth();
  const nav = useNavigate();
  const loc = useLocation() as { state?: { from?: string } };

  useEffect(() => {
    if (!loading && me?.cpinSet) nav(loc.state?.from && loc.state.from !== "/login" ? loc.state.from : "/", { replace: true });
    else if (!loading && me && !me.cpinSet) nav("/onboarding/cpin", { replace: true });
  }, [loading, me, nav, loc.state]);

  return (
    <div className="relative flex min-h-full items-center justify-center overflow-hidden px-4 py-8 sm:px-6 lg:px-8">
      <div className="absolute inset-0 credb-grid opacity-40" />
      <div className="absolute left-1/2 top-0 h-[32rem] w-[32rem] -translate-x-1/2 rounded-full bg-cyan-300/20 blur-3xl" />
      <div className="absolute right-0 top-24 h-72 w-72 rounded-full bg-blue-400/15 blur-3xl" />

      <div className="relative grid w-full max-w-6xl gap-6 lg:grid-cols-[1.05fr_0.95fr]">
        <section className="credb-panel rounded-[2rem] p-8 sm:p-10 lg:p-12">
          <div className="inline-flex items-center gap-2 rounded-full border border-[var(--color-border)] bg-white/70 px-3 py-1 text-[11px] font-medium uppercase tracking-[0.18em] text-slate-600">
            <Sparkles className="h-3.5 w-3.5 text-[var(--color-accent)]" />
            CreDB
          </div>
          <h1 className="mt-6 max-w-xl text-4xl font-semibold tracking-[-0.04em] text-slate-950 sm:text-5xl lg:text-6xl">
            Creator tools that feel calm, focused, and immediate.
          </h1>
          <p className="mt-5 max-w-xl text-base leading-7 text-slate-600 sm:text-lg">
            Sign in with Google to access your dashboard, then link YouTube from inside the app. The interface is tuned for a quiet, premium workflow on desktop and mobile.
          </p>

          <div className="mt-8 grid gap-3 sm:grid-cols-3">
            {[
              { icon: Video, title: "Publishing", body: "Move from idea to upload with less friction." },
              { icon: ShieldCheck, title: "Protected", body: "Private sessions and account controls stay clear." },
              { icon: Sparkles, title: "Premium", body: "A focused workspace for growth and analysis." },
            ].map((item) => (
              <div key={item.title} className="rounded-2xl border border-[var(--color-border)] bg-white/70 p-4">
                <item.icon className="h-5 w-5 text-[var(--color-accent)]" />
                <div className="mt-3 text-sm font-semibold text-slate-900">{item.title}</div>
                <div className="mt-1 text-sm leading-6 text-slate-600">{item.body}</div>
              </div>
            ))}
          </div>
        </section>

        <section className="credb-panel flex flex-col justify-between rounded-[2rem] p-6 sm:p-8 lg:p-10">
          <div>
            <div className="text-xs font-semibold uppercase tracking-[0.22em] text-[var(--color-muted)]">Start here</div>
            <h2 className="mt-3 text-2xl font-semibold tracking-[-0.03em] text-slate-950">Sign in to your workspace</h2>
            <p className="mt-3 max-w-md text-sm leading-6 text-slate-600">
              One account. One dashboard. No feature changes, just a more refined entrance into the product.
            </p>
          </div>

          <div className="mt-8 space-y-4">
            <button
              type="button"
              className="flex w-full items-center justify-center gap-3 rounded-full bg-slate-950 px-5 py-3.5 text-sm font-semibold text-white shadow-lg shadow-slate-950/10 transition hover:-translate-y-0.5 hover:bg-slate-800"
              onClick={() => {
                window.location.href = "https://server-production-9bd3.up.railway.app/api/auth/google";
              }}
            >
              <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden>
                <path
                  fill="currentColor"
                  d="M21.35 11.1H12v2.9h5.35c-.25 1.6-1.9 4.7-5.35 4.7-3.2 0-5.8-2.65-5.8-5.9s2.6-5.9 5.8-5.9c1.8 0 3 .8 3.7 1.5l2.5-2.4C16.55 4.55 14.45 3.5 12 3.5 6.95 3.5 2.9 7.45 2.9 12.5s4.05 9 9.1 9c5.25 0 8.75-3.7 8.75-8.9 0-.6-.05-1.05-.15-1.5z"
                />
              </svg>
              Continue with Google
              <ArrowRight className="h-4 w-4" />
            </button>

            <div className="rounded-2xl border border-[var(--color-border)] bg-white/70 px-4 py-3 text-sm leading-6 text-slate-600">
              Sessions last 30 days.{" "}
              <a className="font-medium text-slate-900 underline decoration-slate-300 underline-offset-4 hover:decoration-slate-500" href="/privacy">
                Privacy
              </a>
              {" "}keeps the policy details close at hand.
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
