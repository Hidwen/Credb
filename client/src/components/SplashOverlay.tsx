import { useEffect, useState } from "react";
import { ArrowUpRight, Sparkles } from "lucide-react";

export function SplashOverlay() {
  const [visible, setVisible] = useState(true);
  const [fadeOut, setFadeOut] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setFadeOut(true);
      setTimeout(() => setVisible(false), 650);
    }, 2600);
    return () => clearTimeout(timer);
  }, []);

  if (!visible) return null;

  return (
    <div
      className={[
        "fixed inset-0 z-[60] overflow-hidden bg-[linear-gradient(180deg,#f8fbff_0%,#eef4fb_58%,#e8eef7_100%)] transition-opacity duration-700",
        fadeOut ? "opacity-0" : "opacity-100",
      ].join(" ")}
    >
      <div className="absolute inset-0 opacity-70">
        <div className="absolute left-[-8%] top-[-8%] h-72 w-72 rounded-full bg-sky-300/40 blur-3xl animate-credb-float" />
        <div className="absolute right-[-5%] top-[10%] h-80 w-80 rounded-full bg-indigo-300/30 blur-3xl animate-credb-float" style={{ animationDelay: "1.3s" }} />
        <div className="absolute bottom-[-10%] left-[18%] h-96 w-96 rounded-full bg-cyan-200/40 blur-3xl animate-credb-float" style={{ animationDelay: "0.7s" }} />
      </div>

      <div className="absolute inset-x-0 top-0 h-px overflow-hidden">
        <div className="h-px w-1/2 bg-gradient-to-r from-transparent via-sky-500/70 to-transparent animate-credb-sweep" />
      </div>

      <div className="relative z-10 flex h-full flex-col items-center justify-center px-6 text-center">
        <div className="credb-panel credb-glow w-full max-w-md rounded-[2rem] px-6 py-8 sm:px-10 sm:py-10">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-[1.5rem] bg-white shadow-[0_14px_40px_rgba(15,23,42,0.12)]">
            <img src="/credblogo.png" alt="CreDB" className="h-14 w-14 object-contain" />
          </div>
          <div className="mt-6 flex items-center justify-center gap-2 text-[11px] font-semibold uppercase tracking-[0.35em] text-slate-500">
            <Sparkles className="h-3.5 w-3.5 text-sky-500" />
            Creator Growth OS
          </div>
          <h1 className="mt-4 text-4xl font-semibold tracking-tight text-slate-950 sm:text-5xl">
            CreDB
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-600">
            A focused command center for solo creators. Track, publish, and grow with a cleaner, calmer workflow.
          </p>

          <div className="mt-7 grid gap-3 text-left sm:grid-cols-3">
            {[
              "Channel insights",
              "Smart publishing",
              "Premium creator tools",
            ].map((item, index) => (
              <div
                key={item}
                className="rounded-2xl border border-slate-200/80 bg-white/80 px-4 py-3 text-xs font-medium text-slate-700 shadow-sm"
                style={{ animationDelay: `${index * 120}ms` }}
              >
                {item}
              </div>
            ))}
          </div>

          <div className="mt-7 flex items-center justify-center gap-2 text-xs font-medium text-slate-500">
            <ArrowUpRight className="h-3.5 w-3.5 text-sky-500" />
            Preparing your workspace
          </div>
          <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-slate-200">
            <div className="h-full w-2/3 rounded-full bg-gradient-to-r from-sky-500 via-cyan-400 to-blue-500 animate-credb-pulse" />
          </div>
        </div>
      </div>
    </div>
  );
}
