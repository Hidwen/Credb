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
      <div className="mx-auto max-w-lg space-y-4 rounded-2xl border border-violet-500/30 bg-gradient-to-b from-violet-500/10 to-transparent p-6 text-sm text-violet-100 shadow-xl shadow-violet-500/5 mt-8">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-violet-500/20 text-violet-300">
          <Sparkles className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-bold text-white">AI Reports are Premium Only</h1>
        <p className="text-slate-300 leading-relaxed">
          Upgrade to unlock Thiva's channel report, recent video performance summary, and content improvement plan.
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

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-white">Thiva Channel Report</h1>
          <p className="mt-1 text-sm text-slate-400">
            A private channel summary built from compact analytics snapshots. Reports are cached for 30 days and only regenerate when you press the button.
          </p>
        </div>
        {lastUpdated && (
          <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-slate-300">
            <Clock className="h-3.5 w-3.5 text-cyan-300" />
            Updated {new Date(lastUpdated).toLocaleString()}
          </div>
        )}
      </div>

      {loading || generating ? (
        <div className="rounded-2xl border border-white/10 bg-[var(--color-surface)]/60 p-12 text-center flex flex-col items-center justify-center space-y-4">
          <Loader2 className="h-8 w-8 animate-spin text-cyan-400" />
          <div className="space-y-1">
            <p className="text-sm font-semibold text-white">{generating ? "Thiva is generating your channel report..." : "Loading cached channel report..."}</p>
            <p className="text-xs text-slate-500">Using compact analytics only, no raw sensitive data.</p>
          </div>
        </div>
      ) : failed ? (
        <div className="flex items-center gap-3 rounded-2xl border border-red-500/20 bg-red-500/10 p-5 text-sm text-red-200">
          <AlertCircle className="h-5 w-5 text-red-400 shrink-0" />
          <div>
            <p className="font-semibold text-white">Report Generation Failed</p>
            <p className="mt-0.5 text-slate-400 text-xs">Could not synthesize the report right now. Try again shortly.</p>
          </div>
        </div>
      ) : !report ? (
        <div className="rounded-2xl border border-white/10 bg-[var(--color-surface)]/60 p-8 text-center space-y-4">
          <div className="text-sm text-slate-400">No cached report is available yet.</div>
          <button
            type="button"
            onClick={() => void generate()}
            className="rounded-xl bg-gradient-to-r from-cyan-400 to-violet-400 px-4 py-2 text-sm font-semibold text-slate-950"
          >
            Generate Channel Report
          </button>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3 items-start">
          <div className="space-y-6 lg:col-span-2">
            <div className="rounded-2xl border border-white/10 bg-[var(--color-surface)]/60 p-6 space-y-3 backdrop-blur shadow-xl">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-400">
                  <BarChart3 className="h-4 w-4" />
                </div>
                <h3 className="text-sm font-semibold text-white uppercase tracking-wider">Executive Summary</h3>
              </div>
              <p className="text-sm text-slate-200 leading-relaxed whitespace-pre-line border-t border-white/5 pt-3">
                {report.report?.executiveSummary ?? report.summary}
              </p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-[var(--color-surface)]/60 p-6 space-y-3 backdrop-blur shadow-xl">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-500/15 text-violet-400">
                  <TrendingUp className="h-4 w-4" />
                </div>
                <h3 className="text-sm font-semibold text-white uppercase tracking-wider">Recent and Older Videos</h3>
              </div>
              <p className="text-sm text-slate-200 leading-relaxed whitespace-pre-line border-t border-white/5 pt-3">
                {report.report?.recentPerformance ?? report.growth}
              </p>
              {report.report?.olderPerformance && (
                <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-line">
                  {report.report.olderPerformance}
                </p>
              )}
            </div>

            <div className="rounded-2xl border border-white/10 bg-[var(--color-surface)]/60 p-6 space-y-3 backdrop-blur shadow-xl">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
                  <ListChecks className="h-4 w-4" />
                </div>
                <h3 className="text-sm font-semibold text-white uppercase tracking-wider">Analytics Explanation</h3>
              </div>
              <p className="text-sm text-slate-200 leading-relaxed whitespace-pre-line border-t border-white/5 pt-3">
                {report.report?.analyticsExplanation ?? report.growth}
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-cyan-500/20 bg-gradient-to-b from-cyan-500/5 to-transparent p-5 backdrop-blur shadow-2xl space-y-4">
            <h3 className="text-sm font-bold text-white">Action Plan</h3>
            <p className="text-[10px] text-slate-500 font-medium">What Thiva recommends next</p>
            <div className="space-y-3 border-t border-white/5 pt-3">
              {(report.report?.contentRecommendations ?? report.improvements).map((item) => (
                <div key={item} className="rounded-xl border border-white/5 bg-black/30 p-3 text-xs text-slate-200">
                  {item}
                </div>
              ))}
            </div>
            {report.report?.plan7Day?.length ? (
              <div className="border-t border-white/5 pt-3 space-y-2">
                <h4 className="text-xs font-semibold text-cyan-200">7 Day Plan</h4>
                {report.report.plan7Day.map((item) => (
                  <div key={item} className="text-xs text-slate-300">• {item}</div>
                ))}
              </div>
            ) : null}
            <button
              type="button"
              onClick={() => void generate()}
              disabled={generating}
              className="w-full rounded-xl bg-white py-2 text-sm font-semibold text-slate-950 disabled:opacity-50"
            >
              Generate Channel Report
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
