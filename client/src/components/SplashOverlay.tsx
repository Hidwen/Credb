import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";

export function SplashOverlay() {
  const [visible, setVisible] = useState(true);
  const [fadeOut, setFadeOut] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setFadeOut(true);
      setTimeout(() => setVisible(false), 800);
    }, 6000);
    return () => clearTimeout(timer);
  }, []);

  if (!visible) return null;

  return (
    <div
      className={
        "fixed inset-0 z-[60] flex flex-col items-center justify-center bg-[var(--color-canvas)] transition-opacity duration-800 " +
        (fadeOut ? "opacity-0" : "opacity-100")
      }
    >
      {/* Animated background orbs */}
      <div className="absolute inset-0 overflow-hidden">
        <div className="absolute -top-40 -left-40 h-[500px] w-[500px] animate-pulse rounded-full bg-cyan-500/5 blur-3xl" />
        <div className="absolute -bottom-40 -right-40 h-[400px] w-[400px] animate-pulse rounded-full bg-violet-500/5 blur-3xl" />
        <div className="absolute top-1/2 left-1/2 h-[300px] w-[300px] -translate-x-1/2 -translate-y-1/2 animate-pulse rounded-full bg-cyan-400/5 blur-3xl" />
      </div>

      {/* CreDB Logo text with entrance animation */}
      <div className="relative z-10 flex flex-col items-center gap-4">
        <div
          className="animate-fade-in-down opacity-0"
          style={{ animationDelay: "0.3s", animationFillMode: "forwards" }}
        >
          <h1 className="text-6xl font-bold tracking-tight text-white md:text-7xl">
            <span className="bg-gradient-to-r from-cyan-300 via-violet-300 to-cyan-200 bg-clip-text text-transparent">
              CreDB
            </span>
          </h1>
        </div>
        <div
          className="animate-fade-in opacity-0"
          style={{ animationDelay: "1.2s", animationFillMode: "forwards" }}
        >
          <p className="text-sm font-medium tracking-widest text-slate-500 uppercase">
            Creator Dashboard
          </p>
        </div>
        <div
          className="mt-4 animate-fade-in opacity-0"
          style={{ animationDelay: "2.0s", animationFillMode: "forwards" }}
        >
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <div className="h-1.5 w-1.5 animate-bounce rounded-full bg-cyan-400" style={{ animationDelay: "0s" }} />
            <div className="h-1.5 w-1.5 animate-bounce rounded-full bg-violet-400" style={{ animationDelay: "0.15s" }} />
            <div className="h-1.5 w-1.5 animate-bounce rounded-full bg-cyan-400" style={{ animationDelay: "0.3s" }} />
          </div>
        </div>
        <div
          className="absolute -bottom-16 animate-fade-in opacity-0"
          style={{ animationDelay: "3s", animationFillMode: "forwards" }}
        >
          <div className="flex items-center gap-2 text-[10px] text-slate-600">
            <Sparkles className="h-3 w-3 text-cyan-400/50" />
            <span>Preparing your dashboard...</span>
          </div>
        </div>
      </div>
    </div>
  );
}