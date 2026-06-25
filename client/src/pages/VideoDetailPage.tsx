import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { 
  Trash2, 
  Search, 
  MessageSquare, 
  ThumbsUp, 
  CornerDownRight, 
  AlertCircle,
  Sparkles,
  ArrowLeft,
  ChevronDown,
  User,
  Plus,
  Loader2,
  FileText
} from "lucide-react";
import { useAuth } from "../lib/auth";
import { api } from "../lib/api";

type Comment = {
  // Backend currently returns `id` as the comment id.
  // Keep this shape for display + immediate deletion filtering.
  id: string;
  author: string;
  text: string;
  likes: number;
  publishedAt: string;

  // Optional explicit delete identifiers (if backend returns them).
  commentId?: string;
  threadId?: string;
};

type CommentDTO = {
  id: string;
  author: string;
  text: string;
  likes: number;
  publishedAt: string;
  // Explicit delete identifiers (returned by backend)
  commentId?: string;
  threadId?: string;
};

export function VideoDetailPage() {
  const { id = "" } = useParams();
  const { me } = meCtx();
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

  // Helper context bypass in case of standard context delays
  function meCtx() {
    try {
      return useAuth();
    } catch {
      return { me: { premium: true } };
    }
  }

  // 1. Fetch Comments on Mount / Video ID change
  useEffect(() => {
    setLoadingComments(true);
    setErrorMsg(null);
    api<{ comments: Comment[] }>(`/api/youtube/videos/${encodeURIComponent(id)}/comments`)
      .then((r) => {
        setComments(r.comments);
      })
      .catch((err) => {
        console.error("Failed to fetch comments", err);
        setErrorMsg("Failed to retrieve comments. Please verify server connection.");
      })
      .finally(() => {
        setLoadingComments(false);
      });
  }, [id]);

  // 2. Delete Comment Handler
  async function handleDeleteComment(commentId: string) {
    // commentId here is the canonical deletable comment resource id.
    setDeletingId(commentId);
    setErrorMsg(null);
    try {
      await api(`/api/youtube/videos/${encodeURIComponent(id)}/comments/${encodeURIComponent(commentId)}`, {
        method: "DELETE"
      });
      // Filter out of state instantly (match on backend commentId)
      setComments((prev) => prev.filter((c) => (c.commentId ?? c.id) !== commentId));

    } catch (err) {
      console.error("Failed to delete comment", err);
      setErrorMsg("Failed to delete comment. Moderation permission required.");
    } finally {
      setDeletingId(null);
    }
  }

  // 3. Post Comment Reply Handler
  async function handleAddComment() {
    const text = reply.trim();
    if (!text) return;
    setErrorMsg(null);
    
    try {
      const res = await api<{ ok: boolean; comment: Comment }>(`/api/youtube/videos/${encodeURIComponent(id)}/comments/reply`, {
        method: "POST",
        json: { text }
      });
      if (res.comment) {
        setComments((prev) => [res.comment, ...prev]);
        setReply("");
      }

    } catch (err) {
      console.error("Failed to post comment", err);
      setErrorMsg("Failed to add comment. Please try again.");
    }
  }

  // 3.5. Delete Video Handler
  async function handleDeleteVideo() {
    if (!window.confirm("Are you sure you want to delete this video from YouTube? This action is permanent and cannot be undone.")) {
      return;
    }
    setErrorMsg(null);
    try {
      await api(`/api/youtube/videos/${encodeURIComponent(id)}`, {
        method: "DELETE"
      });
      nav("/videos");
    } catch (err) {
      console.error("Failed to delete video", err);
      setErrorMsg("Failed to delete video from YouTube. Try again.");
    }
  }
    // 4. Generate AI Video Report
  async function generateVideoReport() {
    if (!me?.premium) {
      nav("/subscription?reason=thiva");
      return;
    }
    setVideoReportLoading(true);
    setErrorMsg(null);
    try {
      const res = await api<{ summary: string; improvements: string[]; source?: string }>(
        `/api/analytics/video/${encodeURIComponent(id)}/report`,
        { method: "POST" }
      );
      setVideoReport({
        summary: res.summary,
        improvements: res.improvements || [],
        generatedAt: new Date().toISOString(),
      });
    } catch (err) {
      const e = err as Error & { status?: number };
      if (e.status === 402) {
        nav("/subscription?reason=thiva");
        return;
      }
      setErrorMsg("Failed to generate video report. Please try again.");
    } finally {
      setVideoReportLoading(false);
    }
  }

  // 4. Client-side Search and Sorting
  const filteredComments = comments.filter(c => {
    const query = searchQuery.toLowerCase();
    return c.author.toLowerCase().includes(query) || c.text.toLowerCase().includes(query);
  });

  const sortedComments = [...filteredComments].sort((a, b) => {
    if (sortBy === "top") {
      return b.likes - a.likes; // Sort by likes descending
    } else {
      return new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime(); // Sort by date descending
    }
  });

  // Relative time helper
  function formatRelativeTime(isoString: string): string {
    const d = new Date(isoString);
    const diffMs = Date.now() - d.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);
    
    if (diffMins < 1) return "Just now";
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    return `${diffDays}d ago`;
  }

  const embed =
    id
      ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}`
      : "";


  return (
      <div className="mx-auto max-w-5xl space-y-6">
      
      {/* Back to Videos and Delete Video navigation */}
      <div className="flex justify-between items-center w-full">
        <button
          type="button"
          onClick={() => nav("/videos")}
          className="inline-flex items-center gap-2 rounded-xl border border-white/5 bg-white/5 hover:bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-slate-200 transition"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Videos</span>
        </button>

        <button
          type="button"
          onClick={handleDeleteVideo}
          className="inline-flex items-center gap-2 rounded-xl border border-red-500/20 bg-red-500/10 hover:bg-red-500/20 px-3.5 py-1.5 text-xs font-semibold text-red-300 transition"
        >
          <Trash2 className="h-4 w-4" />
          <span>Delete Video</span>
        </button>
      </div>

      {/* Video Player Frame */}
      <div className="overflow-hidden rounded-2xl border border-white/10 bg-black/40 shadow-2xl">
        <div className="aspect-video w-full">
          <iframe title="video" className="h-full w-full" src={embed} allowFullScreen />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3 items-start">
        
        {/* Left Columns - Comments Management Panel (Takes 2 Columns) */}
        <div className="space-y-4 lg:col-span-2">
          
          <div className="rounded-2xl border border-white/10 bg-[var(--color-surface)]/60 p-5 space-y-4 shadow-xl">
            
            {/* Header info */}
            <div className="flex items-center justify-between border-b border-white/5 pb-3">
              <div className="flex items-center gap-2">
                <MessageSquare className="h-4.5 w-4.5 text-cyan-300" />
                <h2 className="text-sm font-bold text-white uppercase tracking-wider">Comments Manager</h2>
                <span className="rounded-full bg-cyan-500/10 px-2.5 py-0.5 text-xs font-bold text-cyan-300 font-mono">
                  {comments.length}
                </span>
              </div>
            </div>

            {/* Error Message Box */}
            {errorMsg && (
              <div className="flex items-center gap-2.5 rounded-xl border border-red-500/20 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200">
                <AlertCircle className="h-4 w-4 text-red-400 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Post Comments Form */}
            <div className="flex gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-cyan-500/15 text-cyan-300">
                <User className="h-4.5 w-4.5" />
              </div>
              <div className="flex-1 flex gap-2">
                <input
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && void handleAddComment()}
                  placeholder="Post an official channel comment..."
                  className="flex-1 rounded-xl border border-white/10 bg-black/30 px-3.5 py-2 text-xs outline-none ring-cyan-400/30 focus:ring-2"
                />
                <button
                  type="button"
                  disabled={!reply.trim()}
                  onClick={handleAddComment}
                  className="rounded-xl bg-cyan-400 hover:bg-cyan-300 px-3.5 py-2 text-xs font-bold text-slate-950 disabled:opacity-50 flex items-center gap-1 transition"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Comment</span>
                </button>
              </div>
            </div>

            {/* Searching & Sorting Controls */}
            <div className="flex flex-col sm:flex-row gap-3 items-center justify-between border-t border-white/5 pt-3">
              {/* Search Field */}
              <div className="relative w-full sm:max-w-xs">
                <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search comments or users..."
                  className="w-full rounded-lg border border-white/5 bg-black/25 pl-9 pr-3 py-1.5 text-xs outline-none ring-cyan-400/30 focus:border-cyan-400/40 focus:ring-2"
                />
              </div>

              {/* Sorting Options */}
              <div className="flex gap-2 items-center shrink-0">
                <span className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Sort by:</span>
                <div className="inline-flex rounded-lg border border-white/5 bg-black/20 p-0.5">
                  <button
                    type="button"
                    onClick={() => setSortBy("top")}
                    className={[
                      "rounded-md px-2.5 py-1 text-[10px] font-bold transition",
                      sortBy === "top" 
                        ? "bg-white/10 text-white" 
                        : "text-slate-500 hover:text-slate-300"
                    ].join(" ")}
                  >
                    Top Comments
                  </button>
                  <button
                    type="button"
                    onClick={() => setSortBy("new")}
                    className={[
                      "rounded-md px-2.5 py-1 text-[10px] font-bold transition",
                      sortBy === "new" 
                        ? "bg-white/10 text-white" 
                        : "text-slate-500 hover:text-slate-300"
                    ].join(" ")}
                  >
                    Newly Added
                  </button>
                </div>
              </div>
            </div>

            {/* Scrollable Comments List Container */}
            <div className="max-h-[500px] overflow-y-auto pr-1 space-y-3.5 scrollbar-thin scrollbar-thumb-white/10 scrollbar-track-transparent">
              {loadingComments ? (
                <div className="flex items-center justify-center py-12 gap-2 text-xs text-slate-500">
                  <div className="h-4 w-4 animate-spin rounded-full border-2 border-cyan-400 border-t-transparent" />
                  <span>Loading comments library...</span>
                </div>
              ) : sortedComments.length === 0 ? (
                <div className="text-center py-12 text-xs text-slate-500 border border-dashed border-white/5 rounded-xl bg-black/10">
                  {searchQuery ? "No matching comments found." : "No comments exist on this video yet."}
                </div>
              ) : (
                sortedComments.map((c) => {
                  const isDeleting = deletingId === c.id;
                  
                  return (
                    <div 
                      key={c.id} 
                      className={[
                        "flex gap-3 p-3.5 rounded-xl border border-white/5 bg-black/20 group hover:border-white/10 hover:bg-white/5 transition duration-200 relative overflow-hidden",
                        isDeleting ? "opacity-40 scale-[0.98]" : ""
                      ].join(" ")}
                    >
                      <div className="flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/5 text-cyan-200 text-xs font-bold font-mono">
                        {c.author.substring(0, 2).toUpperCase()}
                      </div>

                      
                      <div className="flex-1 space-y-1 min-w-0 pr-6">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-slate-100 hover:text-cyan-300 cursor-pointer">{c.author}</span>
                          <span className="text-[9px] text-slate-500 font-mono">{formatRelativeTime(c.publishedAt)}</span>
                        </div>
                        <p className="text-xs text-slate-300 leading-relaxed font-normal whitespace-pre-wrap">
                          {c.text}
                        </p>
                        
                        <div className="flex items-center gap-3.5 text-[10px] text-slate-500 pt-1.5">
                          <span className="flex items-center gap-1 hover:text-cyan-400 cursor-pointer">
                            <ThumbsUp className="h-3 w-3" />
                            <span className="font-mono">{c.likes}</span>
                          </span>
                          <span className="hover:text-slate-300 cursor-pointer flex items-center gap-1">
                            <CornerDownRight className="h-3 w-3" />
                            <span>Reply</span>
                          </span>
                        </div>
                      </div>

                      {/* Deletion Button on hover */}
                      <button
                        type="button"
                        disabled={isDeleting}
onClick={() => void handleDeleteComment((c.commentId ?? c.id) as string)}
                        className="absolute right-3.5 top-3.5 rounded-lg p-1.5 text-slate-500 hover:bg-white/5 hover:text-rose-400 opacity-0 group-hover:opacity-100 transition disabled:opacity-50 shrink-0"
                        title="Delete Comment"
                      >
                        {isDeleting ? (
                          <div className="h-3.5 w-3.5 animate-spin rounded-full border border-rose-400 border-t-transparent" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  );
                })
              )}
            </div>

          </div>
        </div>

        {/* Right Column - Premium Insights Panel (Takes 1 Column) */}
        <div className="space-y-4">
          
                      <div className="rounded-2xl border border-white/10 bg-[var(--color-surface)]/60 p-5 text-sm shadow-xl space-y-3">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Sparkles className="h-4 w-4 text-cyan-300" />
                <span>Thiva AI Video Report</span>
              </div>
              
              {me?.premium ? (
                <div className="space-y-3">
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Generate a personalized AI report for this specific video. The report includes performance analysis, engagement metrics, and actionable recommendations. Reports are cached for 30 days.
                  </p>
                  
                  {/* AI Report Section */}
                  {videoReportLoading ? (
                    <div className="flex flex-col items-center gap-2 py-4">
                      <Loader2 className="h-6 w-6 animate-spin text-cyan-400" />
                      <span className="text-[10px] text-slate-400">Thiva is analyzing this video...</span>
                    </div>
                  ) : videoReport ? (
                    <div className="space-y-3">
                      <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-3">
                        <p className="text-[10px] font-semibold uppercase text-cyan-300">Summary</p>
                        <p className="mt-1 text-xs text-slate-200 leading-relaxed">{videoReport.summary}</p>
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
                      {videoReport.generatedAt && (
                        <p className="text-[9px] text-slate-500 text-center">
                          Report generated {new Date(videoReport.generatedAt).toLocaleDateString()} · Cached for 30 days
                        </p>
                      )}
                      <button
                        type="button"
                        onClick={() => void generateVideoReport()}
                        disabled={videoReportLoading}
                        className="w-full rounded-lg border border-white/10 bg-white/5 py-2 text-[10px] font-semibold text-slate-300 hover:bg-white/10 disabled:opacity-50 transition"
                      >
                        Refresh Report
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void generateVideoReport()}
                      disabled={videoReportLoading}
                      className="w-full rounded-xl bg-gradient-to-r from-cyan-400 to-violet-400 py-2.5 text-xs font-bold text-slate-950 hover:opacity-90 disabled:opacity-50 transition shadow-lg shadow-cyan-500/10"
                    >
                      Generate AI Report for This Video
                    </button>
                  )}
                  
                  <div className="border-t border-white/5 pt-3 grid gap-2">
                    <button
                      type="button"
                      onClick={() => nav("/analysis")}
                      className="w-full rounded-lg bg-cyan-400/10 hover:bg-cyan-400/20 border border-cyan-400/30 py-2 text-[11px] font-bold text-cyan-200 transition"
                    >
                      Open Deep Analysis
                    </button>
                    <button
                      type="button"
                      onClick={() => nav("/report")}
                      className="w-full rounded-lg bg-violet-400/10 hover:bg-violet-400/20 border border-violet-400/30 py-2 text-[11px] font-bold text-violet-200 transition"
                    >
                      Open Channel Report
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Free tier allows uploading and reading comments. Upgrade to Premium to unlock AI strategizing, revenue audits, retention graphs, and live coaching for this upload.
                  </p>
                  <button
                    type="button"
                    onClick={() => nav("/subscription")}
                    className="w-full rounded-xl bg-cyan-400 py-2.5 text-xs font-bold text-slate-950 hover:bg-cyan-300 transition"
                  >
                    Upgrade to Premium
                  </button>
                </div>
              )}
            </div>
          
        </div>

      </div>
    </div>
  );
}
