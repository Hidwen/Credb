import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Trash2, Search, MessageSquare, ThumbsUp, CornerDownRight, AlertCircle, Sparkles, ArrowLeft, User, Plus, Loader2 } from "lucide-react";
import { useAuth } from "../lib/auth";
import { api } from "../lib/api";

type Comment = {
  id: string;
  author: string;
  text: string;
  likes: number;
  publishedAt: string;
  commentId?: string;
  threadId?: string;
};

function SkeletonBar({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded bg-white/5 ${className}`} />;
}

export function VideoDetailPage() {
  const { id = "" } = useParams();
  const { me } = useAuth();
  const nav = useNavigate();

  const [comments, setComments] = useState<Comment[]>([]);
  const [reply, setReply] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<"top" | "new">("top");
  const [loadingComments, setLoadingComments] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [videoReport, setVideoReport] = useState<{ summary: string; improvements: string[]; generatedAt?: string } | null>(null);
  const [videoReportLoading, setVideoReportLoading] = useState(false);

  useEffect(() => {
    setLoadingComments(true);
    setErrorMsg(null);
    api<{ comments: Comment[] }>(`/api/youtube/videos/${encodeURIComponent(id)}/comments`)
      .then((r) => setComments(r.comments))
      .catch(() => setErrorMsg("Failed to retrieve comments. Please verify server connection."))
      .finally(() => setLoadingComments(false));
  }, [id]);

  async function handleDeleteComment(commentId: string) {
    setDeletingId(commentId);
    setErrorMsg(null);
    try {
      await api(`/api/youtube/videos/${encodeURIComponent(id)}/comments/${encodeURIComponent(commentId)}`, { method: "DELETE" });
      setComments((prev) => prev.filter((c) => (c.commentId ?? c.id) !== commentId));
    } catch {
      setErrorMsg("Failed to delete comment. Moderation permission required.");
    } finally {
      setDeletingId(null);
    }
  }

  async function handleAddComment() {
    const text = reply.trim();
    if (!text) return;
    try {
      const res = await api<{ ok: boolean; comment: Comment }>(`/api/youtube/videos/${encodeURIComponent(id)}/comments/reply`, {
        method: "POST",
        json: { text },
      });
      if (res.comment) {
        setComments((prev) => [res.comment, ...prev]);
        setReply("");
      }
    } catch {
      setErrorMsg("Failed to add comment. Please try again.");
    }
  }

  async function handleDeleteVideo() {
    if (!window.confirm("Are you sure you want to delete this video from YouTube? This action is permanent and cannot be undone.")) return;
    try {
      await api(`/api/youtube/videos/${encodeURIComponent(id)}`, { method: "DELETE" });
      nav("/videos");
    } catch {
      setErrorMsg("Failed to delete video from YouTube. Try again.");
    }
  }

  async function generateVideoReport() {
    setVideoReportLoading(true);
    setErrorMsg(null);
    try {
      const res = await api<{ summary: string; improvements: string[]; generatedAt?: string }>(
        `/api/analytics/video/${encodeURIComponent(id)}/report`,
        { method: "POST" },
      );
      setVideoReport({
        summary: res.summary,
        improvements: res.improvements || [],
        generatedAt: res.generatedAt ?? new Date().toISOString(),
      });
    } catch (err) {
      const e = err as Error & { status?: number; body?: { message?: string } };
      if (e.status === 402) {
        setErrorMsg("Free video report has already been used. Upgrade to Premium for more.");
        return;
      }
      if (e.status === 429) {
        setErrorMsg("Report requests are rate-limited right now. Please try again shortly.");
        return;
      }
      setErrorMsg(e.body?.message || "Failed to generate video report. Please try again.");
    } finally {
      setVideoReportLoading(false);
    }
  }

  const filteredComments = comments.filter((c) => {
    const q = searchQuery.toLowerCase();
    return c.author.toLowerCase().includes(q) || c.text.toLowerCase().includes(q);
  });

  const sortedComments = [...filteredComments].sort((a, b) =>
    sortBy === "top" ? b.likes - a.likes : new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime(),
  );

  function formatRelativeTime(iso: string) {
    const diffMs = Date.now() - new Date(iso).getTime();
    const mins = Math.floor(diffMs / 60000);
    const hours = Math.floor(mins / 60);
    const days = Math.floor(hours / 24);
    if (mins < 1) return "Just now";
    if (mins < 60) return `${mins}m ago`;
    if (hours < 24) return `${hours}h ago`;
    return `${days}d ago`;
  }

  const embed = id ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}` : "";

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex items-center justify-between">
        <button type="button" onClick={() => nav("/videos")} className="inline-flex items-center gap-2 rounded-xl border border-white/5 bg-white/5 px-3.5 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-white/10">
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Videos</span>
        </button>
        <button type="button" onClick={handleDeleteVideo} className="inline-flex items-center gap-2 rounded-xl border border-red-500/20 bg-red-500/10 px-3.5 py-1.5 text-xs font-semibold text-red-300 transition hover:bg-red-500/20">
          <Trash2 className="h-4 w-4" />
          <span>Delete Video</span>
        </button>
      </div>

      <div className="overflow-hidden rounded-2xl border border-white/10 bg-black/40 shadow-2xl">
        <div className="aspect-video w-full">
          <iframe title="video" className="h-full w-full" src={embed} allowFullScreen />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3 items-start">
        <div className="space-y-4 lg:col-span-2">
          <div className="rounded-2xl border border-white/10 bg-[var(--color-surface)]/60 p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-white/5 pb-3">
              <div className="flex items-center gap-2">
                <MessageSquare className="h-4.5 w-4.5 text-cyan-300" />
                <h2 className="text-sm font-bold uppercase tracking-wider text-white">Comments Manager</h2>
                <span className="rounded-full bg-cyan-500/10 px-2.5 py-0.5 text-xs font-bold font-mono text-cyan-300">{comments.length}</span>
              </div>
            </div>

            {errorMsg && (
              <div className="flex items-center gap-2.5 rounded-xl border border-red-500/20 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200">
                <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="flex gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-cyan-500/15 text-cyan-300">
                <User className="h-4.5 w-4.5" />
              </div>
              <div className="flex flex-1 gap-2">
                <input value={reply} onChange={(e) => setReply(e.target.value)} onKeyDown={(e) => e.key === "Enter" && void handleAddComment()} placeholder="Post an official channel comment..." className="flex-1 rounded-xl border border-white/10 bg-black/30 px-3.5 py-2 text-xs outline-none ring-cyan-400/30 focus:ring-2" />
                <button type="button" disabled={!reply.trim()} onClick={handleAddComment} className="flex items-center gap-1 rounded-xl bg-cyan-400 px-3.5 py-2 text-xs font-bold text-slate-950 transition hover:bg-cyan-300 disabled:opacity-50">
                  <Plus className="h-3.5 w-3.5" />
                  <span>Comment</span>
                </button>
              </div>
            </div>

            <div className="flex flex-col items-center justify-between gap-3 border-t border-white/5 pt-3 sm:flex-row">
              <div className="relative w-full sm:max-w-xs">
                <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
                <input value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Search comments or users..." className="w-full rounded-lg border border-white/5 bg-black/25 py-1.5 pl-9 pr-3 text-xs outline-none ring-cyan-400/30 focus:border-cyan-400/40 focus:ring-2" />
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Sort by:</span>
                <div className="inline-flex rounded-lg border border-white/5 bg-black/20 p-0.5">
                  <button type="button" onClick={() => setSortBy("top")} className={["rounded-md px-2.5 py-1 text-[10px] font-bold transition", sortBy === "top" ? "bg-white/10 text-white" : "text-slate-500 hover:text-slate-300"].join(" ")}>
                    Top Comments
                  </button>
                  <button type="button" onClick={() => setSortBy("new")} className={["rounded-md px-2.5 py-1 text-[10px] font-bold transition", sortBy === "new" ? "bg-white/10 text-white" : "text-slate-500 hover:text-slate-300"].join(" ")}>
                    Newly Added
                  </button>
                </div>
              </div>
            </div>

            <div className="max-h-[500px] space-y-3.5 overflow-y-auto pr-1 scrollbar-thin scrollbar-thumb-white/10 scrollbar-track-transparent">
              {loadingComments ? (
                <div className="space-y-3 py-2">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <div key={i} className="flex gap-3 rounded-xl border border-white/5 bg-black/20 p-3.5">
                      <SkeletonBar className="h-8 w-8 rounded-full" />
                      <div className="flex-1 space-y-2">
                        <SkeletonBar className="h-3 w-32" />
                        <SkeletonBar className="h-3 w-full" />
                        <SkeletonBar className="h-3 w-4/5" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : sortedComments.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/5 bg-black/10 py-12 text-center text-xs text-slate-500">
                  {searchQuery ? "No matching comments found." : "No comments exist on this video yet."}
                </div>
              ) : (
                sortedComments.map((c) => {
                  const isDeleting = deletingId === c.id;
                  return (
                    <div key={c.id} className={["group relative flex gap-3 overflow-hidden rounded-xl border border-white/5 bg-black/20 p-3.5 transition duration-200 hover:border-white/10 hover:bg-white/5", isDeleting ? "scale-[0.98] opacity-40" : ""].join(" ")}>
                      <div className="flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/5 text-xs font-bold font-mono text-cyan-200">{c.author.substring(0, 2).toUpperCase()}</div>
                      <div className="min-w-0 flex-1 space-y-1 pr-6">
                        <div className="flex items-center gap-2">
                          <span className="cursor-pointer text-xs font-bold text-slate-100 hover:text-cyan-300">{c.author}</span>
                          <span className="font-mono text-[9px] text-slate-500">{formatRelativeTime(c.publishedAt)}</span>
                        </div>
                        <p className="whitespace-pre-wrap text-xs font-normal leading-relaxed text-slate-300">{c.text}</p>
                        <div className="flex items-center gap-3.5 pt-1.5 text-[10px] text-slate-500">
                          <span className="flex cursor-pointer items-center gap-1 hover:text-cyan-400">
                            <ThumbsUp className="h-3 w-3" />
                            <span className="font-mono">{c.likes}</span>
                          </span>
                          <span className="flex cursor-pointer items-center gap-1 hover:text-slate-300">
                            <CornerDownRight className="h-3 w-3" />
                            <span>Reply</span>
                          </span>
                        </div>
                      </div>
                      <button type="button" disabled={isDeleting} onClick={() => void handleDeleteComment((c.commentId ?? c.id) as string)} className="absolute right-3.5 top-3.5 shrink-0 rounded-lg p-1.5 text-slate-500 opacity-0 transition hover:bg-white/5 hover:text-rose-400 group-hover:opacity-100 disabled:opacity-50" title="Delete Comment">
                        {isDeleting ? <div className="h-3.5 w-3.5 animate-spin rounded-full border border-rose-400 border-t-transparent" /> : <Trash2 className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <div className="rounded-2xl border border-white/10 bg-[var(--color-surface)]/60 p-5 text-sm shadow-xl space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
              <Sparkles className="h-4 w-4 text-cyan-300" />
              <span>Thiva AI Video Report</span>
            </div>

            <div className="space-y-3">
              <p className="text-xs leading-relaxed text-slate-300">
                Free accounts get one short video report total. Premium accounts can regenerate reports anytime. Reports are cached for 30 days.
              </p>
              {videoReportLoading ? (
                <div className="space-y-3 py-2">
                  <SkeletonBar className="h-24 w-full rounded-xl" />
                  <SkeletonBar className="h-10 w-full rounded-xl" />
                  <SkeletonBar className="h-10 w-full rounded-xl" />
                </div>
              ) : videoReport ? (
                <div className="space-y-3">
                  <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-3">
                    <p className="text-[10px] font-semibold uppercase text-cyan-300">Summary</p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-200">{videoReport.summary}</p>
                  </div>
                  {videoReport.improvements?.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-[10px] font-semibold uppercase text-violet-300">Recommendations</p>
                      {videoReport.improvements.slice(0, 3).map((item, i) => (
                        <div key={i} className="rounded-lg border border-white/5 bg-black/30 p-2 text-[11px] text-slate-300">
                          {item}
                        </div>
                      ))}
                    </div>
                  )}
                  {videoReport.generatedAt && <p className="text-center text-[9px] text-slate-500">Report generated {new Date(videoReport.generatedAt).toLocaleDateString()} · Cached for 30 days</p>}
                  <button type="button" onClick={() => void generateVideoReport()} disabled={videoReportLoading} className="w-full rounded-lg border border-white/10 bg-white/5 py-2 text-[10px] font-semibold text-slate-300 transition hover:bg-white/10 disabled:opacity-50">
                    Refresh Report
                  </button>
                </div>
              ) : (
                <button type="button" onClick={() => void generateVideoReport()} disabled={videoReportLoading} className="w-full rounded-xl bg-gradient-to-r from-cyan-400 to-violet-400 py-2.5 text-xs font-bold text-slate-950 transition hover:opacity-90 disabled:opacity-50">
                  Generate AI Report for This Video
                </button>
              )}

              <div className="grid gap-2 border-t border-white/5 pt-3">
                <button type="button" onClick={() => nav("/analysis")} className="w-full rounded-lg border border-cyan-400/30 bg-cyan-400/10 py-2 text-[11px] font-bold text-cyan-200 transition hover:bg-cyan-400/20">
                  Open Deep Analysis
                </button>
                <button type="button" onClick={() => nav("/report")} className="w-full rounded-lg border border-violet-400/30 bg-violet-400/10 py-2 text-[11px] font-bold text-violet-200 transition hover:bg-violet-400/20">
                  Open Channel Report
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
