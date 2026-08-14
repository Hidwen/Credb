import { useLocation, useNavigate } from "react-router-dom";
import { useEffect } from "react";
import { useAuth } from "../lib/auth";
import { API_ORIGIN } from "../lib/api";

export function LoginPage() {
  const { me, loading } = useAuth();
  const nav = useNavigate();
  const loc = useLocation() as { state?: { from?: string } };

  useEffect(() => {
    if (!loading && me?.cpinSet) nav(loc.state?.from && loc.state.from !== "/login" ? loc.state.from : "/", { replace: true });
    else if (!loading && me && !me.cpinSet) nav("/onboarding/cpin", { replace: true });
  }, [loading, me, nav, loc.state]);

  return (
    <div className="flex min-h-full flex-col items-center justify-center px-6 py-16">
      <div className="w-full max-w-md rounded-3xl border border-white/10 bg-[var(--color-surface)]/80 p-8 shadow-2xl backdrop-blur">
        <div className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-cyan-300/90">CreDB</div>
        <h1 className="text-2xl font-semibold text-white">Welcome back, creator</h1>
        <p className="mt-2 text-sm text-slate-400">
          Sign in with Google for your CreDB account. You’ll link YouTube separately in the Link section.
        </p>
        <button
          type="button"
          className="mt-8 flex w-full items-center justify-center gap-2 rounded-2xl bg-white py-3 text-sm font-semibold text-slate-900 hover:bg-slate-100"
          onClick={() => {
            window.location.href = `${API_ORIGIN}/api/auth/google`;
          }}
        >
          <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden>
            <path
              fill="currentColor"
              d="M21.35 11.1H12v2.9h5.35c-.25 1.6-1.9 4.7-5.35 4.7-3.2 0-5.8-2.65-5.8-5.9s2.6-5.9 5.8-5.9c1.8 0 3 .8 3.7 1.5l2.5-2.4C16.55 4.55 14.45 3.5 12 3.5 6.95 3.5 2.9 7.45 2.9 12.5s4.05 9 9.1 9c5.25 0 8.75-3.7 8.75-8.9 0-.6-.05-1.05-.15-1.5z"
            />
          </svg>
          Continue with Google
        </button>
        <p className="mt-6 text-center text-[11px] text-slate-500">
          Sessions last 30 days, then you’ll need to sign in again.{" "}
          <a className="text-cyan-300/80 hover:underline" href="/privacy">
            Privacy
          </a>
        </p>
      </div>
    </div>
  );
}
