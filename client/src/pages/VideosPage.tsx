import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api";
import { uploadManager } from "../lib/uploadManager";
import { Clock, Loader2 } from "lucide-react";

type Video = {
  id: string;
  title: string;
  thumbnail: string;
  views: number;
  likes: number;
  comments: number;
  publishedAt: string;
};

function SkeletonCard() {
  return (
    <div className="overflow-hidden rounded-2xl border border-white/10 bg-[var(--color-surface)]/60">
      <div className="aspect-video w-full animate-pulse bg-white/5" />
      <div className="space-y-3 p-4">
        <div className="h-4 w-5/6 animate-pulse rounded bg-white/10" />
        <div className="h-3 w-1/2 animate-pulse rounded bg-white/10" />
      </div>
    </div>
  );
}

export function VideosPage() {
  const [items, setItems] = useState<Video[]>([]);
  const [source, setSource] = useState<string>("");
  const [, forceUpdate] = useState({});

  useEffect(() => {
    // Subscribe to upload manager updates
    const unsubscribe = uploadManager.subscribe(() => {
      forceUpdate({});
    });

    void api<{ items: Video[]; source: string }>("/api/youtube/videos").then((r) => {
      setItems(r.items);
      setSource(r.source);
    });

    return unsubscribe;
  }, []);

  const activeUploads = uploadManager.getActiveUploads();
  const scheduledVideos = uploadManager.getScheduledVideos();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-white">Videos</h1>
        <p className="mt-1 text-sm text-slate-400">
          Browse uploads from your linked YouTube channel. Free plan: watch, likes, and comments. Premium unlocks
          analysis, reports, and Thiva from the detail view.
        </p>
        <p className="mt-2 text-[11px] uppercase tracking-wide text-slate-500">Data source: {source || "…"}</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {/* Active Uploads List */}
        {activeUploads.map((upload) => (
          <Link
            key={upload.uploadSessionId}
            to="/#uploads"
            className="group relative overflow-hidden rounded-2xl border border-cyan-500/30 bg-cyan-500/5 transition hover:border-cyan-400/50 hover:shadow-lg hover:shadow-cyan-500/10 flex flex-col justify-between"
          >
            <div className="aspect-video w-full overflow-hidden bg-black/50 flex flex-col items-center justify-center text-cyan-300 gap-2 p-4">
              <Loader2 className="h-8 w-8 animate-spin" />
              <span className="text-xs font-semibold">Uploading {upload.progress}%</span>
            </div>
            <div className="space-y-1.5 p-4 flex-1">
              <div className="line-clamp-2 text-sm font-semibold text-white">{upload.title}</div>
              <div className="flex items-center gap-1.5 text-[11px] text-cyan-200">
                <span>Speed: {upload.speed || "..."}</span>
                <span>·</span>
                <span>ETA: {upload.eta || "..."}</span>
              </div>
            </div>
          </Link>
        ))}

        {/* Scheduled Videos List */}
        {scheduledVideos.map((sch) => (
          <Link
            key={sch.uploadSessionId}
            to="/#uploads"
            className="group relative overflow-hidden rounded-2xl border border-violet-500/30 bg-violet-500/5 transition hover:border-violet-400/50 hover:shadow-lg hover:shadow-violet-500/10 flex flex-col justify-between"
          >
            <div className="aspect-video w-full overflow-hidden bg-black/50 flex flex-col items-center justify-center text-violet-300 gap-2 p-4">
              <Clock className="h-8 w-8" />
              <span className="text-xs font-semibold">Scheduled Publication</span>
            </div>
            <div className="space-y-1.5 p-4 flex-1">
              <div className="line-clamp-2 text-sm font-semibold text-white">{sch.title}</div>
              <div className="text-[11px] text-violet-200 font-mono">
                {sch.scheduledAt ? new Date(sch.scheduledAt).toLocaleString() : ""}
              </div>
            </div>
          </Link>
        ))}

        {/* Published Videos List */}
        {!items.length && !source ? Array.from({ length: 6 }).map((_, i) => <SkeletonCard key={i} />) : items.map((v) => (
          <Link
            key={v.id}
            to={`/videos/${encodeURIComponent(v.id)}`}
            className="group overflow-hidden rounded-2xl border border-white/10 bg-[var(--color-surface)]/60 transition hover:border-cyan-400/30 hover:shadow-lg hover:shadow-cyan-500/10"
          >
            <div className="aspect-video w-full overflow-hidden bg-black/40">
              <img src={v.thumbnail} alt="" className="h-full w-full object-cover opacity-90 transition group-hover:opacity-100" />
            </div>
            <div className="space-y-1 p-4">
              <div className="line-clamp-2 text-sm font-medium text-white">{v.title}</div>
              <div className="flex flex-wrap gap-3 text-[11px] text-slate-400">
                <span>{v.views.toLocaleString()} views</span>
                <span>{v.likes.toLocaleString()} likes</span>
                <span>{v.comments} comments</span>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
