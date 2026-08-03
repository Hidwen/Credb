import { useState, useEffect } from "react";
import { X, Loader2 } from "lucide-react";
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

  // OTP and resetting states
  const [otp, setOtp] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [otpSentAt, setOtpSentAt] = useState<number | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [otpStatus, setOtpStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [otpStatusMsg, setOtpStatusMsg] = useState<string | null>(null);
  const [showOtpFields, setShowOtpFields] = useState(false);

  useEffect(() => {
    if (!open) return;
    setPin("");
    setErr(null);
    setOtp("");
    setNewPin("");
    setConfirmPin("");
    setShowOtpFields(false);
    setOtpStatus("idle");
    setOtpStatusMsg(null);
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
    const diff = (otpSentAt + 120000) - Date.now();
    if (diff <= 0) {
      setResendCooldown(0);
      return;
    }
    setResendCooldown(Math.ceil(diff / 1000));
    const timer = setInterval(() => {
      const d = (otpSentAt + 120000) - Date.now();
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

  async function sendOtp() {
    setOtpStatus("sending");
    setOtpStatusMsg("Sending OTP to your email...");
    try {
      await api("/api/auth/cpin/forgot", { method: "POST" });
      setOtpSentAt(Date.now());
      setOtpStatus("sent");
      setOtpStatusMsg("OTP sent successfully!");
      setShowOtpFields(true);
    } catch (err: any) {
      setOtpStatus("error");
      const data = err.body || {};
      setOtpStatusMsg(data.message || "Could not send OTP. Verify server SMTP settings.");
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
      setErr(null);
      setOtpStatusMsg("C-PIN reset successfully! You can verify with your new PIN now.");
      setOtp("");
      setNewPin("");
      setConfirmPin("");
      setShowOtpFields(false);
      setOtpStatus("idle");
    } catch (err: any) {
      const data = err.body || {};
      setErr(data.message || "Incorrect OTP or invalid PIN.");
      if (err.status === 423 && data.lockedUntil) {
        setLockedUntil(new Date(data.lockedUntil).getTime());
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-sm rounded-2xl border border-white/10 bg-[var(--color-elevated)] p-5 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <div className="text-sm font-semibold text-white">Confirm with C-PIN</div>
            <div className="text-xs text-slate-400">Publishing is blocked until your PIN is correct.</div>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-white/10">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Section 1: Standard C-PIN verification */}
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
        </div>

        <hr className="my-4 border-white/5" />

        {/* Section 2: OTP triggers and actions */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-400">Forgot C-PIN?</span>
            <button
              type="button"
              disabled={otpStatus === "sending" || resendCooldown > 0}
              onClick={() => void sendOtp()}
              className="text-xs text-cyan-300 font-semibold hover:underline disabled:opacity-50 disabled:hover:no-underline"
            >
              {otpStatus === "sending" ? (
                <span className="flex items-center gap-1">
                  <Loader2 className="h-3 w-3 animate-spin" /> Sending...
                </span>
              ) : resendCooldown > 0 ? (
                `Resend in ${resendCooldown}s`
              ) : (
                "Send OTP to Email"
              )}
            </button>
          </div>

          {otpStatusMsg && (
            <p
              className={`text-xs p-2 rounded-lg ${
                otpStatus === "error"
                  ? "bg-red-500/10 text-red-300 border border-red-500/25"
                  : otpStatus === "sent"
                  ? "bg-emerald-500/10 text-emerald-300 border border-emerald-500/25"
                  : "bg-white/5 text-slate-300"
              }`}
            >
              {otpStatusMsg}
            </p>
          )}

          {/* Section 3: OTP inputs (collapsible) */}
          {showOtpFields && (
            <div className="pt-2 border-t border-white/5 space-y-3">
              <div className="text-xs font-semibold text-cyan-200">Reset C-PIN Form</div>
              <div>
                <label className="text-[10px] uppercase tracking-wider text-slate-400">6-Digit OTP</label>
                <input
                  inputMode="numeric"
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="000000"
                  className="mt-1 w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-center font-mono text-lg tracking-[0.2em] outline-none focus:ring-1 focus:ring-cyan-400"
                />
              </div>
              <div>
                <label className="text-[10px] uppercase tracking-wider text-slate-400">New 4-Digit C-PIN</label>
                <input
                  inputMode="numeric"
                  maxLength={4}
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
                  placeholder="••••"
                  className="mt-1 w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-center font-mono text-lg tracking-[0.2em] outline-none focus:ring-1 focus:ring-cyan-400"
                />
              </div>
              <div>
                <label className="text-[10px] uppercase tracking-wider text-slate-400">Confirm New C-PIN</label>
                <input
                  inputMode="numeric"
                  maxLength={4}
                  value={confirmPin}
                  onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
                  placeholder="••••"
                  className="mt-1 w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-center font-mono text-lg tracking-[0.2em] outline-none focus:ring-1 focus:ring-cyan-400"
                />
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleResetWithOtp()}
                className="w-full rounded-xl bg-gradient-to-r from-cyan-400 to-violet-400 py-2 text-xs font-semibold text-slate-950 hover:opacity-90 disabled:opacity-50"
              >
                Reset &amp; Save C-PIN
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
