import { useEffect, useMemo, useState } from "react";

const INTRO_VIDEO = "https://samplelib.com/lib/preview/mp4/sample-5s.mp4";

type SplashOverlayProps = {
  visible: boolean;
  durationMs: number;
  onDone?: () => void;
};

export function SplashOverlay({ visible, durationMs, onDone }: SplashOverlayProps) {
  const [progress, setProgress] = useState(0);
  const [phase, setPhase] = useState<"loading" | "pop">("loading");

  const circleStyle = useMemo(
    () => ({
      background: `conic-gradient(from 270deg, rgba(96, 165, 250, 1) 0 ${progress}%, rgba(255,255,255,0.08) ${progress}% 100%)`,
    }),
    [progress],
  );

  useEffect(() => {
    if (!visible) {
      setProgress(0);
      setPhase("loading");
      return;
    }

    setPhase("loading");
    const started = Date.now();
    const tick = window.setInterval(() => {
      const elapsed = Date.now() - started;
      const pct = Math.min(100, (elapsed / durationMs) * 100);
      setProgress(pct);
      if (pct >= 96) setPhase("pop");
    }, 16);

    return () => window.clearInterval(tick);
  }, [durationMs, visible]);

  if (!visible) return null;

  return (
    <div className="fixed inset-0 z-[60] overflow-hidden bg-black">
      <video
        className="absolute inset-0 h-full w-full object-cover opacity-30"
        autoPlay
        muted
        playsInline
        loop
        preload="auto"
        aria-hidden="true"
      >
        <source src={INTRO_VIDEO} type="video/mp4" />
      </video>

      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(255,255,255,0.05),transparent_28%),linear-gradient(180deg,rgba(3,5,8,0.78),rgba(3,5,8,0.92))]" />

      <div className="relative z-10 flex h-full items-center justify-center px-6">
        <div className="flex flex-col items-center text-center">
          <div
            className={[
              "relative flex h-28 w-28 items-center justify-center transition-transform duration-1000 ease-[cubic-bezier(.2,.9,.18,1)]",
              phase === "pop" ? "scale-125" : "scale-100",
            ].join(" ")}
          >
            <div className="absolute inset-0 rounded-full blur-xl bg-sky-400/15" />
            <div className="absolute inset-0 rounded-full border border-white/10 bg-black/20" />
            <div className="absolute inset-2 rounded-full border border-white/10 bg-black/35 shadow-[0_0_40px_rgba(96,165,250,0.12)]" />
            <div className="absolute inset-4 rounded-full border border-white/8" />
            <div className="absolute inset-0 rounded-full opacity-95" style={circleStyle} />
            <div className="absolute inset-[10px] rounded-full bg-black/92" />

            <div className="absolute inset-0 rounded-full border border-white/10" style={{ transform: "rotate(44deg)" }} />
            <div className="absolute left-1/2 top-1/2 h-[2px] w-[72px] -translate-x-1/2 -translate-y-1/2 bg-white/80 shadow-[0_0_18px_rgba(255,255,255,0.8)]" />

            <div className="relative z-10 flex h-20 w-20 items-center justify-center rounded-full bg-black/90 shadow-[0_0_28px_rgba(96,165,250,0.18)]">
              <img
                src="/credblogo.png"
                alt="CreDB"
                className={[
                  "h-12 w-12 object-contain transition-all duration-1000 ease-[cubic-bezier(.2,.9,.18,1)]",
                  phase === "pop" ? "scale-150 drop-shadow-[0_0_18px_rgba(255,255,255,0.45)]" : "scale-100",
                ].join(" ")}
              />
            </div>
          </div>

          <div className="mt-7 text-center">
            <h1 className="text-4xl font-semibold tracking-[0.2em] text-white drop-shadow-[0_0_12px_rgba(255,255,255,0.18)] sm:text-5xl">
              CreDB
            </h1>
            <div className="mt-2 text-[11px] uppercase tracking-[0.55em] text-slate-400">
              Creator Dashboard
            </div>
          </div>
        </div>
      </div>

      <div
        className={[
          "absolute inset-0 bg-black transition-opacity duration-1000",
          phase === "pop" ? "opacity-35" : "opacity-0",
        ].join(" ")}
      />

      <style>{`
        @keyframes credb-intro-pop {
          0% { transform: scale(1); }
          42% { transform: scale(1.18); }
          100% { transform: scale(1.10); }
        }
      `}</style>
    </div>
  );
}
