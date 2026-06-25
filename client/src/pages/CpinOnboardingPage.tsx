import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";

export function CpinOnboardingPage() {
  const { refresh, me } = useAuth();
  const nav = useNavigate();
  const [pin, setPin] = useState("");
  const [confirm, setConfirm] = useState("");
  const [err, setErr] = useState<string | null>(null);

  if (me?.cpinSet) {
    nav("/", { replace: true });
    return null;
  }

  async function save() {
    setErr(null);
    if (!/^\d{4}$/.test(pin) || pin !== confirm) {
      setErr("Pins must match and be exactly 4 digits.");
      return;
    }
    await api("/api/auth/cpin/setup", { method: "POST", json: { pin } });
    await refresh();
    nav("/", { replace: true });
  }

  return (
    <div className="mx-auto flex min-h-full max-w-lg flex-col justify-center px-4 py-12">
      <div className="rounded-3xl border border-white/10 bg-[var(--color-surface)]/80 p-8 shadow-xl">
        <h1 className="text-xl font-semibold text-white">Create your C-PIN</h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-400">
          Your <span className="text-cyan-200">C-PIN</span> is a 4-digit code that confirms every publish. If someone is
          on your computer, they still cannot ship a video without it. You can reset it from email if you forget —
          configure SMTP on the server (see <code className="font-mono text-[11px] text-cyan-200">ENV_KEYS.md</code>).
        </p>
        <div className="mt-6 grid gap-3">
          <label className="text-xs text-slate-400">
            C-PIN
            <input
              inputMode="numeric"
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
              className="mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 font-mono text-lg tracking-widest outline-none ring-cyan-400/30 focus:ring-2"
            />
          </label>
          <label className="text-xs text-slate-400">
            Confirm C-PIN
            <input
              inputMode="numeric"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value.replace(/\D/g, "").slice(0, 4))}
              className="mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 font-mono text-lg tracking-widest outline-none ring-cyan-400/30 focus:ring-2"
            />
          </label>
        </div>
        {err && <p className="mt-3 text-sm text-amber-300">{err}</p>}
        <button
          type="button"
          onClick={() => void save().catch(() => setErr("Could not save C-PIN."))}
          className="mt-6 w-full rounded-2xl bg-gradient-to-r from-cyan-400 to-violet-400 py-3 text-sm font-semibold text-slate-950"
        >
          Save &amp; continue
        </button>
        <button
          type="button"
          onClick={() => void api("/api/auth/logout", { method: "POST" }).then(() => nav("/login"))}
          className="mt-3 w-full rounded-xl border border-white/15 py-2 text-sm text-slate-300 hover:bg-white/5"
        >
          Sign out
        </button>
      </div>
    </div>
  );
}
