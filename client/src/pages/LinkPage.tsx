import { useEffect, useState } from "react";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";

export function LinkPage() {
  const { me, refresh } = useAuth();
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    if (p.get("youtube") === "linked") setMsg("YouTube linked successfully.");
    if (p.get("youtube") === "error") setMsg("Could not complete YouTube linking. Check API keys and redirect URIs.");
  }, []);

  async function connect() {
    setMsg(null);
    try {
      const r = await api<{ url?: string; error?: string; message?: string }>("/api/youtube/authorize");
      if (r.url) window.location.href = r.url;
      else setMsg(r.message ?? "YouTube OAuth not configured.");
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  async function unlink() {
    await api("/api/youtube/unlink", { method: "POST" });
    await refresh();
    setMsg("YouTube unlinked.");
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-white">Link YouTube</h1>
        <p className="mt-1 text-sm text-slate-400">
          CreDB login uses Google for identity only. Connect your YouTube channel with a separate OAuth consent — you
          stay in control of scopes and can unlink anytime.
        </p>
      </div>
      {msg && <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-4 py-3 text-sm text-cyan-50">{msg}</div>}
      <div className="flex items-center gap-4 rounded-2xl border border-white/10 bg-[var(--color-surface)]/70 p-4">
        {me?.youtubeChannelThumb ? (
          <img src={me.youtubeChannelThumb} alt="" className="h-16 w-16 rounded-full object-cover ring-2 ring-white/10" />
        ) : (
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-red-500/20 text-lg font-bold text-red-200">
            YT
          </div>
        )}
        <div className="flex-1">
          <div className="text-sm font-semibold text-white">{me?.youtubeChannelTitle ?? "YouTube not linked"}</div>
          <div className="text-xs text-slate-500">{me?.youtubeLinked ? "Connected" : "Not connected"}</div>
        </div>
        {me?.youtubeLinked ? (
          <button
            type="button"
            onClick={() => void unlink()}
            className="rounded-xl border border-white/15 px-4 py-2 text-xs font-medium text-slate-200 hover:bg-white/5"
          >
            Unlink
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void connect()}
            className="rounded-xl bg-red-500 px-4 py-2 text-xs font-semibold text-white hover:bg-red-400"
          >
            Link YouTube
          </button>
        )}
      </div>
    </div>
  );
}
