import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Sparkles, Loader2, AlertCircle, Clock, TrendingUp, ListChecks, BarChart3 } from "lucide-react";
import { useAuth } from "../lib/auth";
import { api } from "../lib/api";

type ChannelReport = {
  summary: string;
  growth: string;
  improvements: string[];
  source?: string;
  cached?: boolean;
  generatedAt?: string;
  report?: {
    executiveSummary: string;
    recentPerformance: string;
    olderPerformance: string;
    analyticsExplanation: string;
    strengths: string[];
    weaknesses: string[];
    growthOpportunities: string[];
    contentRecommendations: string[];
    plan7Day: string[];
    plan30Day: string[];
  };
};

function SkeletonLine({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded bg-white/5 ${className}`} />;
}

export function ReportPage() {
  const { me } = useAuth();
  const nav = useNavigate();
  const [report, setReport] = useState<ChannelReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    if (!me?.premium) return;
    setLoading(true);
    setFailed(false);
    api<ChannelReport>("/api/analytics/channel/report")
      .then((res) => {
        setReport(res?.report ? res : null);
        if (res?.generatedAt || res?.cached) setLastUpdated(res.generatedAt ?? new Date().toISOString());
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
    try {
      const res = await api<ChannelReport>("/api/analytics/channel/report", { method: "POST" });
      setReport(res);
      setLastUpdated(res.generatedAt ?? new Date().toISOString());
    } catch (err) {
      console.error("Failed to generate channel report", err);
      setFailed(true);
    } finally {
      setGenerating(false);
    }
  }

  if (!me?.premium) {
    return (
      <div className="mx-auto mt-8 max-w-lg space-y-4 rounded-2xl border border-violet-500/30 bg-gradient-to-b from-violet-500/10 to-transparent p-6 text-sm text-violet-100 shadow-xl shadow-violet-500/5">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-violet-500/20 text-violet-300">
          <Sparkles className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-bold text-white">AI Reports are Premium Only</h1>
        <p className="leading-relaxed text-slate-300">
          Upgrade to unlock Thiva&apos;s channel report, recent video performance summary, and content improvement plan.
        </p>
        <button
          type="button"
          onClick={() => nav("/subscription")}
          className="w-full rounded-xl bg-gradient-to-r from-cyan-400 to-violet-400 py-3 text-sm font-semibold text-slate-950 transition hover:opacity-95 shadow-md shadow-cyan-500/15"
        >
          Upgrade to Premium
        </button>
      </div>
    );
  }

  const content = report?.report;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-white">Thiva Channel Report</h1>
          <p className="mt-1 text-sm text-slate-400">
            Generate once, then reuse the cached report for 30 days unless you explicitly refresh it.
          </p>
        </div>
        {lastUpdated && (
          <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-slate-300">
            <Clock className="h-3.5 w-3.5 text-cyan-300" />
            Updated {new Date(lastUpdated).toLocaleString()}
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-white/10 bg-[var(--color-surface)]/60 p-4 md:p-5 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="text-sm font-semibold text-white">Channel report controls</div>
          <p className="text-xs text-slate-400">Reports remain cached for 30 days after generation.</p>
        </div>
        <button
          type="button"
          onClick={() => void generate()}
          disabled={generating}
          className="rounded-xl bg-gradient-to-r from-cyan-400 to-violet-400 px-4 py-2 text-sm font-semibold text-slate-950 disabled:opacity-50"
        >
          {report ? "Regenerate Channel Report" : "Generate Channel Report"}
        </button>
      </div>

      {loading || generating ? (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="rounded-2xl border border-white/10 bg-[var(--color-surface)]/60 p-6">
                <SkeletonLine className="h-4 w-40" />
                <SkeletonLine className="mt-4 h-3 w-full" />
                <SkeletonLine className="mt-3 h-3 w-11/12" />
                <SkeletonLine className="mt-3 h-3 w-10/12" />
              </div>
            ))}
          </div>
          <div className="rounded-2xl border border-white/10 bg-[var(--color-surface)]/60 p-6 space-y-3">
            <SkeletonLine className="h-4 w-28" />
            <div className="space-y-2 pt-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <SkeletonLine key={i} className="h-10 w-full rounded-xl" />
              ))}
            </div>
          </div>
        </div>
      ) : failed ? (
        <div className="flex items-center gap-3 rounded-2xl border border-red-500/20 bg-red-500/10 p-5 text-sm text-red-200">
          <AlertCircle className="h-5 w-5 shrink-0 text-red-400" />
          <div>
            <p className="font-semibold text-white">Report Generation Failed</p>
            <p className="mt-0.5 text-xs text-slate-400">Could not synthesize the report right now. Try again shortly.</p>
          </div>
        </div>
      ) : !report ? (
        <div className="rounded-2xl border border-white/10 bg-[var(--color-surface)]/60 p-8 text-center text-sm text-slate-400">
          No cached report is available yet. Use the button above to generate one.
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3 items-start">
          <div className="space-y-6 lg:col-span-2">
            <div className="rounded-2xl border border-white/10 bg-[var(--color-surface)]/60 p-6 space-y-3 shadow-xl backdrop-blur">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-400">
                  <BarChart3 className="h-4 w-4" />
                </div>
                <h3 className="text-sm font-semibold uppercase tracking-wider text-white">Executive Summary</h3>
              </div>
              <p className="whitespace-pre-line border-t border-white/5 pt-3 text-sm leading-relaxed text-slate-200">
                {content?.executiveSummary ?? report.summary}
              </p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-[var(--color-surface)]/60 p-6 space-y-3 shadow-xl backdrop-blur">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-500/15 text-violet-400">
                  <TrendingUp className="h-4 w-4" />
                </div>
                <h3 className="text-sm font-semibold uppercase tracking-wider text-white">Recent and Older Videos</h3>
              </div>
              <p className="whitespace-pre-line border-t border-white/5 pt-3 text-sm leading-relaxed text-slate-200">
                {content?.recentPerformance ?? report.growth}
              </p>
              {content?.olderPerformance && (
                <p className="whitespace-pre-line text-sm leading-relaxed text-slate-300">
                  {content.olderPerformance}
                </p>
              )}
            </div>

            <div className="rounded-2xl border border-white/10 bg-[var(--color-surface)]/60 p-6 space-y-3 shadow-xl backdrop-blur">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
                  <ListChecks className="h-4 w-4" />
                </div>
                <h3 className="text-sm font-semibold uppercase tracking-wider text-white">Analytics Explanation</h3>
              </div>
              <p className="whitespace-pre-line border-t border-white/5 pt-3 text-sm leading-relaxed text-slate-200">
                {content?.analyticsExplanation ?? report.growth}
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-cyan-500/20 bg-gradient-to-b from-cyan-500/5 to-transparent p-5 shadow-2xl backdrop-blur space-y-4">
            <h3 className="text-sm font-bold text-white">Action Plan</h3>
            <p className="text-[10px] font-medium text-slate-500">What Thiva recommends next</p>
            <div className="space-y-3 border-t border-white/5 pt-3">
              {(content?.contentRecommendations ?? report.improvements).map((item) => (
                <div key={item} className="rounded-xl border border-white/5 bg-black/30 p-3 text-xs text-slate-200">
                  {item}
                </div>
              ))}
            </div>
            {content?.plan7Day?.length ? (
              <div className="border-t border-white/5 pt-3 space-y-2">
                <h4 className="text-xs font-semibold text-cyan-200">7 Day Plan</h4>
                {content.plan7Day.map((item) => (
                  <div key={item} className="text-xs text-slate-300">• {item}</div>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
