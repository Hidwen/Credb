import { useState } from "react";
import { X } from "lucide-react";
import { api } from "../lib/api";

type Props = {
  open: boolean;
  onClose: () => void;
  onVerified: (publishToken: string) => void;
};

export function CpinModal({ open, onClose, onVerified }: Props) {
  const [pin, setPin] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  async function verify() {
    setErr(null);
    if (!/^\d{4}$/.test(pin)) {
      setErr("Enter your 4-digit C-PIN.");
      return;
    }
    setBusy(true);
    try {
      const r = await api<{ publishToken: string }>("/api/auth/cpin/verify-publish", { method: "POST", json: { pin } });
      setPin("");
      onVerified(r.publishToken);
      onClose();
    } catch {
      setErr("Incorrect C-PIN. Try again or use Forgot C-PIN.");
    } finally {
      setBusy(false);
    }
  }

  async function forgot() {
    setBusy(true);
    setErr(null);
    try {
      await api("/api/auth/cpin/forgot", { method: "POST" });
      setErr("If SMTP is configured, check your email for a new C-PIN. Otherwise check server logs.");
    } catch {
      setErr("Could not reset C-PIN right now.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-sm rounded-2xl border border-white/10 bg-[var(--color-elevated)] p-5 shadow-2xl">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <div className="text-sm font-semibold text-white">Confirm with C-PIN</div>
            <div className="text-xs text-slate-400">Publishing is blocked until your PIN is correct.</div>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-white/10">
            <X className="h-4 w-4" />
          </button>
        </div>
        <input
          inputMode="numeric"
          maxLength={4}
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
          placeholder="••••"
          className="mb-3 w-full rounded-xl border border-white/10 bg-black/40 px-3 py-3 text-center font-mono text-2xl tracking-[0.4em] outline-none ring-cyan-400/40 focus:ring-2"
        />
        {err && <p className="mb-3 text-xs text-amber-300">{err}</p>}
        <div className="flex flex-col gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void verify()}
            className="w-full rounded-xl bg-cyan-400 py-2.5 text-sm font-semibold text-slate-950 disabled:opacity-50"
          >
            Verify &amp; continue
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void forgot()}
            className="w-full rounded-xl border border-white/10 py-2 text-xs text-slate-300 hover:bg-white/5"
          >
            Forgot C-PIN — email me a new one
          </button>
        </div>
      </div>
    </div>
  );
}
