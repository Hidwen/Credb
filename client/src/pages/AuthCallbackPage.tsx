import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";

export function AuthCallbackPage() {
  const nav = useNavigate();
  const { refresh } = useAuth();
  const [error, setError] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const ticket = params.get("ticket");
    const next = params.get("next") || "/";

    window.history.replaceState(null, "", "/auth/callback");

    if (!ticket) {
      setError(true);
      return;
    }

    void api<{ ok: boolean; next?: string }>("/api/auth/exchange", {
      method: "POST",
      json: { ticket },
    })
      .then(async (result) => {
        await refresh();
        nav(result.next || next, { replace: true });
      })
      .catch(() => {
        setError(true);
        nav("/login?error=oauth", { replace: true });
      });
  }, [nav, refresh]);

  return (
    <div className="flex h-full items-center justify-center text-sm text-slate-400">
      {error ? "Sign in failed. Redirecting..." : "Finishing sign in..."}
    </div>
  );
}
