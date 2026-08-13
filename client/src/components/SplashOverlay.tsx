import { useEffect, useState } from "react";

export function SplashOverlay() {
  const [visible, setVisible] = useState(true);
  const [fadeOut, setFadeOut] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setFadeOut(true);
      setTimeout(() => setVisible(false), 550);
    }, 5600);
    return () => clearTimeout(timer);
  }, []);

  if (!visible) return null;

  return (
    <div
      className={[
        "fixed inset-0 z-[60] overflow-hidden bg-[radial-gradient(circle_at_top,rgba(88,199,255,0.08),transparent_22%),linear-gradient(180deg,#04060a_0%,#070b11_60%,#05070b_100%)] transition-opacity duration-500",
        fadeOut ? "opacity-0" : "opacity-100",
      ].join(" ")}
    >
      <div className="absolute inset-0">
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent animate-credb-sweep" />
        <div className="absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-white/10 to-transparent animate-credb-sweep" style={{ animationDelay: "1.1s" }} />
      </div>

      <div className="relative z-10 flex h-full items-center justify-center px-5">
        <div className="w-full max-w-md text-center">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-[1.5rem] bg-white/5 ring-1 ring-white/10 shadow-[0_18px_60px_rgba(0,0,0,0.35)]">
            <img src="/credblogo.png" alt="CreDB" className="h-12 w-12 object-contain" />
          </div>
          <h1 className="mt-6 text-4xl font-semibold tracking-tight text-white sm:text-5xl">CreDB</h1>
          <p className="mt-2 text-sm tracking-[0.25em] text-slate-500 uppercase">Creator Dashboard</p>

          <div className="mt-8 overflow-hidden rounded-[1.5rem] border border-white/8 bg-white/4 p-3">
            <div className="relative aspect-[16/9] overflow-hidden rounded-[1.1rem] bg-[linear-gradient(180deg,#0a1018_0%,#05070b_100%)]">
              <div className="absolute inset-0 opacity-70">
                <div className="absolute left-[8%] top-[18%] h-[62%] w-px bg-white/8" />
                <div className="absolute left-[28%] top-[18%] h-[62%] w-px bg-white/8" />
                <div className="absolute left-[48%] top-[18%] h-[62%] w-px bg-white/8" />
                <div className="absolute left-[68%] top-[18%] h-[62%] w-px bg-white/8" />
                <div className="absolute left-[12%] right-[12%] top-[24%] h-[1px] bg-white/8" />
                <div className="absolute left-[12%] right-[12%] top-[52%] h-[1px] bg-white/8" />
                <div className="absolute left-[12%] right-[12%] top-[74%] h-[1px] bg-white/8" />
              </div>
              <div className="absolute inset-0 bg-[linear-gradient(90deg,transparent,rgba(88,199,255,0.16),transparent)] animate-credb-sweep" />
              <div className="absolute left-[14%] top-[18%] h-[64%] w-[10%] rounded-full bg-sky-400/18 blur-2xl animate-credb-float" />
              <div className="absolute right-[18%] top-[16%] h-[58%] w-[18%] rounded-full bg-indigo-400/14 blur-2xl animate-credb-float" style={{ animationDelay: "0.9s" }} />
              <div className="absolute inset-x-10 bottom-7 h-[3px] rounded-full bg-white/12">
                <div className="h-full w-1/2 rounded-full bg-gradient-to-r from-sky-500 via-cyan-300 to-indigo-400 animate-credb-pulse" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
