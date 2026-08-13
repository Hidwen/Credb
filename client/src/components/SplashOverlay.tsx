import { useEffect, useState } from "react";

export function SplashOverlay() {
  const [visible, setVisible] = useState(true);
  const [fadeOut, setFadeOut] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setFadeOut(true);
      setTimeout(() => setVisible(false), 550);
    }, 2300);
    return () => clearTimeout(timer);
  }, []);

  if (!visible) return null;

  return (
    <div
      className={[
        "fixed inset-0 z-[60] overflow-hidden bg-[radial-gradient(circle_at_top,rgba(88,199,255,0.12),transparent_28%),linear-gradient(180deg,#06080d_0%,#090d14_55%,#05070b_100%)] transition-opacity duration-500",
        fadeOut ? "opacity-0" : "opacity-100",
      ].join(" ")}
    >
      <div className="credb-grid absolute inset-0 opacity-35" />
      <div className="absolute inset-0">
        <div className="absolute left-[10%] top-[16%] h-40 w-40 rounded-full border border-sky-400/20 animate-credb-orbit" />
        <div className="absolute left-[10%] top-[16%] h-2 w-2 rounded-full bg-sky-300 shadow-[0_0_18px_rgba(88,199,255,0.7)] animate-credb-orbit" />
        <div className="absolute right-[14%] top-[28%] h-64 w-64 rounded-full border border-indigo-300/12 animate-credb-float" />
        <div className="absolute bottom-[14%] left-[50%] h-72 w-72 -translate-x-1/2 rounded-full bg-sky-500/8 blur-3xl animate-credb-float" style={{ animationDelay: "0.8s" }} />
      </div>

      <div className="relative z-10 flex h-full items-center justify-center px-5">
        <div className="credb-panel w-full max-w-lg rounded-[2rem] px-6 py-7 sm:px-8 sm:py-8">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="flex h-16 w-16 items-center justify-center rounded-[1.25rem] bg-white/5 ring-1 ring-white/8">
                <img src="/credblogo.png" alt="CreDB" className="h-11 w-11 object-contain" />
              </div>
              <div>
                <div className="text-xs uppercase tracking-[0.35em] text-slate-500">CreDB</div>
                <h1 className="mt-2 text-3xl font-semibold tracking-tight text-white">Creator Growth OS</h1>
              </div>
            </div>
            <div className="hidden sm:flex items-center gap-2 rounded-full border border-sky-400/15 bg-sky-400/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.28em] text-sky-200">
              Loading
            </div>
          </div>

          <p className="mt-5 max-w-md text-sm leading-relaxed text-slate-400">
            A focused workspace for solo creators to publish, review analytics, and move fast without the clutter.
          </p>

          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            {[
              "Creator analytics",
              "Publishing workflow",
              "Premium plan tools",
            ].map((item) => (
              <div key={item} className="rounded-2xl border border-white/6 bg-white/4 px-4 py-3 text-xs font-medium text-slate-200">
                {item}
              </div>
            ))}
          </div>

          <div className="mt-7">
            <div className="h-1.5 overflow-hidden rounded-full bg-white/6">
              <div className="h-full w-2/3 rounded-full bg-gradient-to-r from-sky-500 via-cyan-300 to-indigo-400 animate-credb-pulse" />
            </div>
            <div className="mt-3 flex items-center justify-between text-[11px] uppercase tracking-[0.25em] text-slate-500">
              <span>Initializing</span>
              <span>Syncing session</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
