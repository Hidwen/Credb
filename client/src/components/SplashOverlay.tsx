import { useEffect, useState } from "react";

const INTRO_VIDEO = "https://samplelib.com/lib/preview/mp4/sample-5s.mp4";

export function SplashOverlay() {
  const [visible, setVisible] = useState(true);
  const [fadeOut, setFadeOut] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setFadeOut(true);
      setTimeout(() => setVisible(false), 500);
    }, 6000);
    return () => clearTimeout(timer);
  }, []);

  if (!visible) return null;

  return (
    <div
      className={[
        "fixed inset-0 z-[60] overflow-hidden bg-black transition-opacity duration-500",
        fadeOut ? "opacity-0" : "opacity-100",
      ].join(" ")}
    >
      <video
        className="absolute inset-0 h-full w-full object-cover opacity-45"
        autoPlay
        muted
        playsInline
        loop
        preload="auto"
        aria-hidden="true"
      >
        <source src={INTRO_VIDEO} type="video/mp4" />
      </video>

      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(255,255,255,0.08),transparent_28%),linear-gradient(180deg,rgba(3,5,8,0.72),rgba(3,5,8,0.84))]" />
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-white/10 to-transparent" />

      <div className="relative z-10 flex h-full items-center justify-center px-6">
        <div className="text-center">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-[1.4rem] border border-white/10 bg-black/35 backdrop-blur-sm shadow-[0_20px_80px_rgba(0,0,0,0.5)]">
            <img src="/credblogo.png" alt="CreDB" className="h-12 w-12 object-contain" />
          </div>
          <h1 className="mt-6 text-4xl font-semibold tracking-[0.18em] text-white sm:text-5xl">CreDB</h1>
          <p className="mt-2 text-xs uppercase tracking-[0.5em] text-slate-400">Creator Dashboard</p>
        </div>
      </div>
    </div>
  );
}
