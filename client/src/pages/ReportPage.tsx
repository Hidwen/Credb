import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Sparkles, AlertCircle, Clock, TrendingUp, ListChecks, BarChart3, ShieldAlert } from "lucide-react";
import { useAuth } from "../lib/auth";
import { api } from "../lib/api";

type ChannelReport = {
  summary: string;
  growth: string;
  improvements: string[];
  generatedAt?: string;
};

type ApiResponse = {
  report: ChannelReport | null;
  canRegenerate: boolean;
};

function SkeletonBlock() {
  return (
    <div className="space-y-4 rounded-3xl border border-white/5 bg-[var(--color-surface)]/40 p-6 shadow-xl backdrop-blur animate-pulse">
      <div className="flex items-center gap-3">
        <div className="h-8 w-8 rounded-xl bg-white/5"></div>
        <div className="h-4 bg-white/10 rounded w-1/3"></div>
      </div>
      <div className="space-y-2 border-t border-white/5 pt-4">
        <div className="h-3 bg-white/5 rounded w-full"></div>
        <div className="h-3 bg-white/5 rounded w-11/12"></div>
        <div className="h-3 bg-white/5 rounded w-4/5"></div>
        <div className="h-3 bg-white/5 rounded w-5/6"></div>
      </div>
    </div>
  );
}

function SkeletonActionPlan() {
  return (
    <div className="rounded-3xl border border-cyan-500/10 bg-gradient-to-b from-cyan-500/5 to-transparent p-6 shadow-2xl backdrop-blur space-y-5 animate-pulse">
      <div className="h-4 bg-white/15 rounded w-1/2"></div>
      <div className="h-2.5 bg-white/5 rounded w-1/3"></div>
      <div className="space-y-3 border-t border-white/5 pt-4">
        <div className="h-12 bg-white/5 rounded-2xl w-full"></div>
        <div className="h-12 bg-white/5 rounded-2xl w-full"></div>
        <div className="h-12 bg-white/5 rounded-2xl w-full"></div>
      </div>
    </div>
  );
}

export function ReportPage() {
  const { me } = useAuth();
  const nav = useNavigate();
  const [report, setReport] = useState<ChannelReport | null>(null);
  const [canRegenerate, setCanRegenerate] = useState(true);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    if (!me?.premium) return;
    setLoading(true);
    setFailed(false);
    setErrorMsg(null);
    api<ApiResponse>("/api/analytics/channel/report")
      .then((res) => {
        setReport(res.report);
        setCanRegenerate(res.canRegenerate);
      })
      .catch((err) => {
        console.error("Failed to load channel report", err);
        setFailed(true);
      })
      .finally(() => setLoading(false));
  }, [me?.premium]);

  async function generate() {
    setGenerating(true);
    setFailed(false);
    setErrorMsg(null);
    try {
      const res = await api<ApiResponse>("/api/analytics/channel/report", { method: "POST" });
      setReport(res.report);
      setCanRegenerate(res.canRegenerate);
    } catch (err: any) {
      console.error("Failed to generate channel report", err);
      setFailed(true);
      const data = err.data || {};
      setErrorMsg(data.message || "Failed to generate report. Please try again later.");
    } finally {
      setGenerating(false);
    }
  }

  if (!me?.premium) {
    return (
      <div className="mx-auto mt-12 max-w-lg space-y-5 rounded-3xl border border-violet-500/20 bg-gradient-to-b from-violet-500/10 to-transparent p-8 text-center text-violet-100 shadow-2xl backdrop-blur">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-500/20 text-violet-300">
          <Sparkles className="h-7 w-7" />
        </div>
        <h1 className="text-2xl font-bold text-white tracking-tight">Thiva Reports are Premium Only</h1>
        <p className="text-sm leading-relaxed text-slate-400">
          Unlock in-depth channel performance analyses, video retention diagnostics, and automated content strategy suggestions designed by Thiva AI.
        </p>
        <button
          type="button"
          onClick={() => nav("/subscription")}
          className="w-full rounded-2xl bg-gradient-to-r from-cyan-400 to-violet-400 py-3 text-sm font-semibold text-slate-950 transition hover:scale-[1.02] shadow-lg shadow-cyan-500/15"
        >
          Upgrade to Premium
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-8 max-w-6xl mx-auto px-4 py-6">
      {/* Header section */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-extrabold text-white tracking-tight">Thiva Channel Report</h1>
          <p className="mt-1 text-sm text-slate-400">
            Automated intelligence reports generated from your channel statistics.
          </p>
        </div>
        {report?.generatedAt && (
          <div className="inline-flex items-center gap-2 rounded-2xl border border-white/10 bg-white/5 px-4 py-1.5 text-xs text-slate-300 backdrop-blur self-start sm:self-auto">
            <Clock className="h-3.5 w-3.5 text-cyan-300" />
            <span>Updated {new Date(report.generatedAt).toLocaleString()}</span>
          </div>
        )}
      </div>

      {/* Control panel */}
      <div className="rounded-3xl border border-white/5 bg-[var(--color-surface)]/40 p-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between shadow-lg backdrop-blur">
        <div>
          <h2 className="text-base font-bold text-white">Generation Controls</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            To prevent performance spam, reports are locked for 30 days once successfully compiled.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void generate()}
          disabled={generating || loading || !canRegenerate}
          className="rounded-2xl bg-gradient-to-r from-cyan-400 to-violet-400 px-6 py-2.5 text-sm font-bold text-slate-950 transition hover:scale-[1.02] disabled:opacity-30 disabled:hover:scale-100 shadow-md shadow-cyan-500/10"
        >
          {generating ? "Generating..." : report ? "Regenerate (30d Lock)" : "Generate Report"}
        </button>
      </div>

      {/* Loading Skeleton state */}
      {loading || generating ? (
        <div className="space-y-6">
          <div className="p-3 text-center text-xs text-cyan-200 bg-cyan-900/10 border border-cyan-500/15 rounded-2xl flex items-center justify-center gap-2 animate-pulse">
            <Sparkles className="h-4 w-4 text-cyan-400 animate-spin" />
            <span>{generating ? "Thiva is analyzing metrics and compiling new report..." : "Loading report..."}</span>
          </div>
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="space-y-6 lg:col-span-2">
              <SkeletonBlock />
              <SkeletonBlock />
            </div>
            <SkeletonActionPlan />
          </div>
        </div>
      ) : failed ? (
        <div className="flex items-start gap-4 rounded-3xl border border-red-500/10 bg-red-500/5 p-6 text-sm text-red-200">
          <ShieldAlert className="h-6 w-6 shrink-0 text-red-400" />
          <div>
            <p className="font-bold text-white text-base">Generation Failed</p>
            <p className="mt-1 text-slate-400 text-xs leading-relaxed">
              {errorMsg || "Could not synthesize the report right now. Please verify that your YouTube channel analytics are linked properly."}
            </p>
          </div>
        </div>
      ) : !report ? (
        <div className="rounded-3xl border border-white/5 bg-[var(--color-surface)]/20 p-12 text-center text-sm text-slate-500">
          No cached report is currently available for this channel. Click the button above to generate your first analysis.
        </div>
      ) : (
        /* Main Report Layout */
        <div className="grid gap-6 lg:grid-cols-3 items-start">
          <div className="space-y-6 lg:col-span-2">
            {/* Executive Summary */}
            <div className="rounded-3xl border border-white/5 bg-[var(--color-surface)]/30 p-6 space-y-4 shadow-xl backdrop-blur">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-400">
                  <BarChart3 className="h-5 w-5" />
                </div>
                <h3 className="text-sm font-bold uppercase tracking-wider text-white">Executive Summary</h3>
              </div>
              <p className="whitespace-pre-line border-t border-white/5 pt-4 text-sm leading-relaxed text-slate-200">
                {report.summary}
              </p>
            </div>

            {/* Performance Analysis */}
            <div className="rounded-3xl border border-white/5 bg-[var(--color-surface)]/30 p-6 space-y-4 shadow-xl backdrop-blur">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-500/15 text-violet-400">
                  <TrendingUp className="h-5 w-5" />
                </div>
                <h3 className="text-sm font-bold uppercase tracking-wider text-white">Recent Performance</h3>
              </div>
              <p className="whitespace-pre-line border-t border-white/5 pt-4 text-sm leading-relaxed text-slate-200">
                {report.growth}
              </p>
            </div>
          </div>

          {/* Action Recommendations Block */}
          <div className="rounded-3xl border border-cyan-500/15 bg-gradient-to-b from-cyan-500/5 to-transparent p-6 shadow-2xl backdrop-blur space-y-5">
            <div>
              <h3 className="text-base font-bold text-white">Action Plan</h3>
              <p className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold mt-0.5">Recommendations from Thiva AI</p>
            </div>
            <div className="space-y-3 border-t border-white/5 pt-4">
              {report.improvements.map((item, idx) => (
                <div
                  key={idx}
                  className="rounded-2xl border border-white/5 bg-black/30 p-4 text-xs leading-relaxed text-slate-300 flex items-start gap-3"
                >
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-cyan-400/10 text-[10px] font-bold text-cyan-400">
                    {idx + 1}
                  </span>
                  <span>{item}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
