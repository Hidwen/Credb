import { useState, useEffect } from "react";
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

  // Lockout states
  const [lockedUntil, setLockedUntil] = useState<number | null>(null);
  const [lockoutTimeLeft, setLockoutTimeLeft] = useState(0);

  // OTP modes/states
  const [mode, setMode] = useState<"verify" | "otp-reset">("verify");
  const [otp, setOtp] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [otpSentAt, setOtpSentAt] = useState<number | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    if (!open) return;
    // reset states when opening
    setPin("");
    setErr(null);
    setMode("verify");
  }, [open]);

  // Lockout timer
  useEffect(() => {
    if (!lockedUntil) return;
    const diff = lockedUntil - Date.now();
    if (diff <= 0) {
      setLockedUntil(null);
      setLockoutTimeLeft(0);
      return;
    }
    setLockoutTimeLeft(Math.ceil(diff / 1000));
    const timer = setInterval(() => {
      const d = lockedUntil - Date.now();
      if (d <= 0) {
        setLockedUntil(null);
        setLockoutTimeLeft(0);
        clearInterval(timer);
      } else {
        setLockoutTimeLeft(Math.ceil(d / 1000));
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [lockedUntil]);

  // Resend cooldown timer
  useEffect(() => {
    if (!otpSentAt) return;
    const diff = (otpSentAt + 60000) - Date.now();
    if (diff <= 0) {
      setResendCooldown(0);
      return;
    }
    setResendCooldown(Math.ceil(diff / 1000));
    const timer = setInterval(() => {
      const d = (otpSentAt + 60000) - Date.now();
      if (d <= 0) {
        setResendCooldown(0);
        clearInterval(timer);
      } else {
        setResendCooldown(Math.ceil(d / 1000));
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [otpSentAt]);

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
    } catch (err: any) {
      if (err.status === 423) {
        const data = err.body || {};
        setLockedUntil(data.lockedUntil ? new Date(data.lockedUntil).getTime() : Date.now() + 60000);
        setErr(data.message || "Locked out.");
      } else if (err.status === 403) {
        const data = err.body || {};
        setErr(data.message || "Incorrect C-PIN.");
      } else {
        setErr("Incorrect C-PIN. Try again or reset.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function forgot() {
    setBusy(true);
    setErr(null);
    try {
      await api("/api/auth/cpin/forgot", { method: "POST" });
      setOtpSentAt(Date.now());
      setMode("otp-reset");
      setErr("OTP sent to your Google email.");
    } catch (err: any) {
      if (err.status === 429) {
        const data = err.body || {};
        setErr(data.message || "Too many requests. Please wait.");
        setMode("otp-reset");
      } else {
        setErr("Could not request OTP reset right now.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleResetWithOtp() {
    setErr(null);
    if (!/^\d{6}$/.test(otp)) {
      setErr("Enter the 6-digit OTP.");
      return;
    }
    if (!/^\d{4}$/.test(newPin) || newPin !== confirmPin) {
      setErr("Pins must match and be exactly 4 digits.");
      return;
    }
    setBusy(true);
    try {
      await api("/api/auth/cpin/reset-with-otp", {
        method: "POST",
        json: { otp, newPin },
      });
      setErr("C-PIN reset successfully. Enter your new C-PIN to verify.");
      setMode("verify");
      setOtp("");
      setNewPin("");
      setConfirmPin("");
    } catch (err: any) {
      const data = err.body || {};
      setErr(data.message || "Incorrect OTP or invalid PIN.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-sm rounded-2xl border border-white/10 bg-[var(--color-elevated)] p-5 shadow-2xl">
        {mode === "verify" ? (
          <>
            <div className="mb-3 flex items-center justify-between">
              <div>
                <div className="text-sm font-semibold text-white">Confirm with C-PIN</div>
                <div className="text-xs text-slate-400">Publishing is blocked until your PIN is correct.</div>
              </div>
              <button type="button" onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-white/10">
                <X className="h-4 w-4" />
              </button>
            </div>
            
            {lockoutTimeLeft > 0 ? (
              <div className="mb-4 text-center py-4 bg-red-500/10 border border-red-500/20 rounded-xl">
                <div className="text-sm font-semibold text-red-400">Security Lockout Active</div>
                <div className="text-xs text-slate-300 mt-1">Please wait {lockoutTimeLeft}s before trying again.</div>
              </div>
            ) : (
              <input
                inputMode="numeric"
                maxLength={4}
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
                placeholder="••••"
                className="mb-3 w-full rounded-xl border border-white/10 bg-black/40 px-3 py-3 text-center font-mono text-2xl tracking-[0.4em] outline-none ring-cyan-400/40 focus:ring-2"
              />
            )}
            
            {err && <p className="mb-3 text-xs text-amber-300">{err}</p>}
            
            <div className="flex flex-col gap-2">
              <button
                type="button"
                disabled={busy || lockoutTimeLeft > 0}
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
                Forgot C-PIN — reset with OTP
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="mb-3 flex items-center justify-between">
              <div>
                <div className="text-sm font-semibold text-white">Reset C-PIN with OTP</div>
                <div className="text-xs text-slate-400">Enter the 6-digit OTP sent to your email.</div>
              </div>
              <button type="button" onClick={() => { setMode("verify"); setErr(null); }} className="rounded-lg p-1 text-slate-400 hover:bg-white/10">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 mb-3">
              <div>
                <label className="text-xs text-slate-400">6-Digit OTP</label>
                <input
                  inputMode="numeric"
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="000000"
                  className="mt-1 w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-center font-mono text-lg tracking-[0.3em] outline-none ring-cyan-400/40 focus:ring-2"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400">New 4-Digit C-PIN</label>
                <input
                  inputMode="numeric"
                  maxLength={4}
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
                  placeholder="••••"
                  className="mt-1 w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-center font-mono text-lg tracking-[0.3em] outline-none ring-cyan-400/40 focus:ring-2"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400">Confirm New C-PIN</label>
                <input
                  inputMode="numeric"
                  maxLength={4}
                  value={confirmPin}
                  onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
                  placeholder="••••"
                  className="mt-1 w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-center font-mono text-lg tracking-[0.3em] outline-none ring-cyan-400/40 focus:ring-2"
                />
              </div>
            </div>

            {err && <p className="mb-3 text-xs text-amber-300">{err}</p>}

            <div className="flex flex-col gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleResetWithOtp()}
                className="w-full rounded-xl bg-gradient-to-r from-cyan-400 to-violet-400 py-2.5 text-sm font-semibold text-slate-950"
              >
                Reset C-PIN
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busy || resendCooldown > 0}
                  onClick={() => void forgot()}
                  className="flex-1 rounded-xl border border-white/10 py-2 text-xs text-slate-300 hover:bg-white/5 disabled:opacity-50"
                >
                  {resendCooldown > 0 ? `Resend (${resendCooldown}s)` : "Resend OTP"}
                </button>
                <button
                  type="button"
                  onClick={() => { setMode("verify"); setErr(null); }}
                  className="flex-1 rounded-xl border border-white/10 py-2 text-xs text-slate-300 hover:bg-white/5"
                >
                  Cancel
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
