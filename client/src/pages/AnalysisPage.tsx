import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  BarChart,
  Bar,
  AreaChart,
  Area,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  Cell,
  Legend
} from "recharts";
import { 
  TrendingUp, 
  Globe, 
  Calendar, 
  DollarSign, 
  Eye, 
  Users, 
  Clock, 
  Sparkles,
  FileVideo,
  ChevronRight,
  Info,
  Play,
  Share2,
  Tv,
  HelpCircle,
  Activity
} from "lucide-react";
import { useAuth } from "../lib/auth";
import { api } from "../lib/api";

type Video = {
  id: string;
  title: string;
  thumbnail: string;
  views: number;
  likes: number;
  comments: number;
  publishedAt: string;
};

type VideoAnalytics = {
  id: string;
  title: string;
  thumbnail: string;
  views: number;
  likes: number;
  comments: number;
  publishedAt: string;
  estimatedRevenueUsd: number;
  rpm: number;
  cpm: number;
  ctr: number;
  averageViewDuration: string;
  averageViewPercentage: number;
  countries: { country: string; percentage: number }[];
  ageGroups: { age: string; percentage: number }[];
  peakTime: string;
  viewsAtPeak: number;
  viewsNow: number;
  hourlyViews: { hour: string; views: number }[];
  retentionCurve: { second: number; retention: number }[];
  source: string;
};

function SkeletonBlock({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-2xl bg-white/5 ${className}`} />;
}

export function AnalysisPage() {
  const { me } = useAuth();
  const nav = useNavigate();
  
  const [videos, setVideos] = useState<Video[]>([]);
  const [selectedVideo, setSelectedVideo] = useState<Video | null>(null);
  const [analytics, setAnalytics] = useState<VideoAnalytics | null>(null);
  
  const [loadingVideos, setLoadingVideos] = useState(true);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);
  const [isDemoMode, setIsDemoMode] = useState(false);

  // Colors for charts
  const colors = ["#22d3ee", "#a78bfa", "#f43f5e", "#fbbf24", "#10b981"];

  // 1. Fetch channel videos on mount
  useEffect(() => {
    setLoadingVideos(true);
    api<{ items: Video[]; source: string }>("/api/youtube/videos")
      .then((res) => {
        setVideos(res.items);
        setIsDemoMode(res.source.startsWith("mock"));
        if (res.items.length > 0) {
          setSelectedVideo(res.items[0]);
        }
      })
      .catch((err) => {
        console.error("Failed to load videos", err);
        setIsDemoMode(true);
      })
      .finally(() => {
        setLoadingVideos(false);
      });
  }, [me?.premium]);

  // 2. Fetch video specific deep analytics when selectedVideo changes
  useEffect(() => {
    if (!selectedVideo) return;

    setLoadingAnalytics(true);
    api<VideoAnalytics>(`/api/analytics/video/${encodeURIComponent(selectedVideo.id)}`)
      .then((res) => {
        setAnalytics(res);
        setIsDemoMode(res.source.startsWith("mock"));
      })
      .catch((err) => {
        console.error("Failed to load video analytics", err);
      })
      .finally(() => {
        setLoadingAnalytics(false);
      });
  }, [selectedVideo]);

  const showInitialLoading = loadingVideos || (!analytics && loadingAnalytics);

  return (
    <div className="space-y-6">
      {/* Title Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-white">Deep Video Analytics</h1>
          <p className="mt-1 text-sm text-slate-400">
            Select an upload to audit micro-retention, peak velocity, demographics, and estimated video revenue.
          </p>
        </div>
        
        {isDemoMode && (
          <div className="inline-flex items-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3.5 py-1 text-xs font-semibold text-cyan-200">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-cyan-500"></span>
            </span>
            Demo Mode (Simulated Data)
          </div>
        )}
      </div>

      {/* Video Selection Hub */}
      <div className="rounded-2xl border border-white/10 bg-[var(--color-surface)]/40 p-4 backdrop-blur">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">Published Video Library</h2>
        
        {loadingVideos ? (
          <div className="flex gap-4 overflow-x-auto pb-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="flex-none w-72 rounded-xl border border-white/5 bg-black/20 p-2.5">
                <SkeletonBlock className="aspect-video w-full" />
                <div className="mt-3 space-y-2">
                  <SkeletonBlock className="h-4 w-5/6" />
                  <SkeletonBlock className="h-3 w-2/5" />
                </div>
              </div>
            ))}
          </div>
        ) : videos.length === 0 ? (
          <div className="text-center py-8 text-sm text-slate-500">
            No published videos found. Link your YouTube channel or check back later!
          </div>
        ) : (
          <div className="flex gap-4 overflow-x-auto pb-2 scrollbar-thin scrollbar-thumb-white/10 scrollbar-track-transparent">
            {videos.map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => setSelectedVideo(v)}
                className={[
                  "flex-none flex items-center gap-3 w-72 p-2.5 rounded-xl border text-left transition select-none",
                  selectedVideo?.id === v.id
                    ? "border-cyan-400/40 bg-cyan-500/10 shadow-lg shadow-cyan-500/5"
                    : "border-white/5 bg-black/20 hover:border-white/10 hover:bg-white/5"
                ].join(" ")}
              >
                <div className="h-12 w-20 shrink-0 overflow-hidden rounded-lg bg-black/40">
                  <img src={v.thumbnail} alt="" className="h-full w-full object-cover" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-white leading-tight">{v.title}</p>
                  <p className="mt-1 text-[10px] text-slate-500 font-mono">
                    {v.views.toLocaleString()} views · {v.likes.toLocaleString()} likes
                  </p>
                </div>
                <ChevronRight className={["h-4 w-4 shrink-0 transition", selectedVideo?.id === v.id ? "text-cyan-300 translate-x-0.5" : "text-slate-600"].join(" ")} />
              </button>
            ))}
          </div>
        )}
      </div>

      {showInitialLoading ? (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="rounded-2xl border border-white/10 bg-[var(--color-surface)]/70 p-5">
                <SkeletonBlock className="h-3 w-24" />
                <SkeletonBlock className="mt-3 h-7 w-28" />
                <SkeletonBlock className="mt-3 h-3 w-20" />
              </div>
            ))}
          </div>
          <div className="grid gap-6 lg:grid-cols-3">
            <SkeletonBlock className="h-[420px] lg:col-span-2" />
            <SkeletonBlock className="h-[420px]" />
            <SkeletonBlock className="h-[300px]" />
            <SkeletonBlock className="h-[300px]" />
            <SkeletonBlock className="h-[300px]" />
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {loadingAnalytics && analytics && (
            <div className="pointer-events-none fixed inset-0 z-10 bg-black/10">
              <div className="absolute inset-x-4 top-20 mx-auto flex max-w-fit items-center gap-2 rounded-full border border-white/10 bg-black/60 px-3 py-1 text-xs text-slate-200 shadow-lg backdrop-blur">
                <span className="h-2 w-2 animate-pulse rounded-full bg-cyan-400" />
                Updating analytics
              </div>
            </div>
          )}
          
          {/* Dashboard Summary Cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {/* Revenue Card */}
            <div className="relative overflow-hidden rounded-2xl border border-cyan-500/20 bg-gradient-to-br from-cyan-500/5 to-transparent p-5 shadow-lg shadow-cyan-500/5">
              <div className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-500/10 text-cyan-300">
                <DollarSign className="h-5 w-5" />
              </div>
              <div className="text-xs font-medium text-slate-400 uppercase tracking-wide">Est. Revenue</div>
              <div className="mt-2 text-2xl font-bold text-white">${analytics.estimatedRevenueUsd.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
              <div className="mt-1 text-[10px] text-slate-500 font-mono">
                RPM: ${analytics.rpm.toFixed(2)} · Playback CPM: ${analytics.cpm.toFixed(2)}
              </div>
            </div>

            {/* Views Card */}
            <div className="rounded-2xl border border-white/10 bg-[var(--color-surface)]/70 p-5">
              <div className="absolute right-8 top-3 flex h-9 w-9 items-center justify-center rounded-xl bg-slate-500/10 text-slate-400 lg:static lg:float-right">
                <Eye className="h-5 w-5" />
              </div>
              <div className="text-xs font-medium text-slate-400 uppercase tracking-wide">Total Views</div>
              <div className="mt-2 text-2xl font-bold text-white">{analytics.views.toLocaleString()}</div>
              <div className="mt-1 text-[10px] text-slate-500 font-mono">
                CTR: {analytics.ctr.toFixed(1)}% · Likes: {analytics.likes.toLocaleString()}
              </div>
            </div>

            {/* Retention Average Card */}
            <div className="rounded-2xl border border-white/10 bg-[var(--color-surface)]/70 p-5">
              <div className="absolute right-8 top-3 flex h-9 w-9 items-center justify-center rounded-xl bg-slate-500/10 text-slate-400 lg:static lg:float-right">
                <Clock className="h-5 w-5" />
              </div>
              <div className="text-xs font-medium text-slate-400 uppercase tracking-wide">Avg Retention</div>
              <div className="mt-2 text-2xl font-bold text-white">{analytics.averageViewPercentage}%</div>
              <div className="mt-1 text-[10px] text-slate-500 font-mono">
                Avg Duration: {analytics.averageViewDuration}
              </div>
            </div>

            {/* Upload Date Card */}
            <div className="rounded-2xl border border-white/10 bg-[var(--color-surface)]/70 p-5">
              <div className="absolute right-8 top-3 flex h-9 w-9 items-center justify-center rounded-xl bg-slate-500/10 text-slate-400 lg:static lg:float-right">
                <Calendar className="h-5 w-5" />
              </div>
              <div className="text-xs font-medium text-slate-400 uppercase tracking-wide">Uploaded At</div>
              <div className="mt-2 text-lg font-bold text-white truncate">
                {new Date(analytics.publishedAt).toLocaleDateString(undefined, { dateStyle: "medium" })}
              </div>
              <div className="mt-1 text-[10px] text-slate-500 font-mono">
                Time: {new Date(analytics.publishedAt).toLocaleTimeString(undefined, { timeStyle: "short" })}
              </div>
            </div>
          </div>

          {/* Graphics & Charts Container */}
          <div className="grid gap-6 lg:grid-cols-3">
            
            {/* Retention Curve Area Chart (Takes 2 Columns) */}
            <div className="rounded-2xl border border-white/10 bg-[var(--color-surface)]/50 p-5 lg:col-span-2 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-white">Audience Retention Curve</h3>
                  <p className="text-[11px] text-slate-500">Monitor viewer percentage over video duration</p>
                </div>
                <div className="inline-flex items-center gap-1 text-[10px] text-slate-400 bg-white/5 border border-white/10 rounded-lg px-2 py-1">
                  <Info className="h-3.5 w-3.5 text-cyan-300" />
                  <span>Hook: First 30s is critical</span>
                </div>
              </div>
              
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={analytics.retentionCurve} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <defs>
                      <linearGradient id="colorRetention" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#22d3ee" stopOpacity={0.3}/>
                        <stop offset="95%" stopColor="#22d3ee" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#ffffff11" />
                    <XAxis 
                      dataKey="second" 
                      stroke="#475569" 
                      fontSize={10}
                      tickFormatter={(sec) => {
                        const m = Math.floor(sec / 60);
                        const s = sec % 60;
                        return `${m}:${s < 10 ? "0" : ""}${s}`;
                      }}
                    />
                    <YAxis 
                      stroke="#475569" 
                      fontSize={10} 
                      domain={[0, 100]}
                      tickFormatter={(val) => `${val}%`}
                    />
                    <Tooltip
                      contentStyle={{ background: "#12151c", border: "1px solid #242a38", borderRadius: 12 }}
                      labelStyle={{ color: "#94a3b8", fontSize: 11 }}
                      itemStyle={{ color: "#22d3ee", fontSize: 12, fontWeight: "bold" }}
                      formatter={(value) => [`${value}% Retention`]}
                      labelFormatter={(sec) => {
                        const m = Math.floor(Number(sec) / 60);
                        const s = Number(sec) % 60;
                        return `Video Time: ${m}:${s < 10 ? "0" : ""}${s}`;
                      }}
                    />
                    <Area 
                      type="monotone" 
                      dataKey="retention" 
                      stroke="#22d3ee" 
                      strokeWidth={2}
                      fillOpacity={1} 
                      fill="url(#colorRetention)" 
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>

              {/* Retention Annotations */}
              <div className="grid gap-3 grid-cols-3 text-center border-t border-white/5 pt-3">
                <div className="p-2 rounded-xl bg-black/20 border border-white/5">
                  <p className="text-[10px] text-slate-500 font-semibold uppercase tracking-wider">Hook Phase</p>
                  <p className="text-sm font-bold text-cyan-300 mt-0.5">
                    {analytics.retentionCurve[1]?.retention || 78}%
                  </p>
                  <p className="text-[9px] text-slate-500">First 30 seconds</p>
                </div>
                <div className="p-2 rounded-xl bg-black/20 border border-white/5">
                  <p className="text-[10px] text-slate-500 font-semibold uppercase tracking-wider">Core Body</p>
                  <p className="text-sm font-bold text-violet-300 mt-0.5">
                    {analytics.retentionCurve[4]?.retention || 59}%
                  </p>
                  <p className="text-[9px] text-slate-500">Mid-video baseline</p>
                </div>
                <div className="p-2 rounded-xl bg-black/20 border border-white/5">
                  <p className="text-[10px] text-slate-500 font-semibold uppercase tracking-wider">Outro Action</p>
                  <p className="text-sm font-bold text-rose-300 mt-0.5">
                    {analytics.retentionCurve[analytics.retentionCurve.length - 1]?.retention || 32}%
                  </p>
                  <p className="text-[9px] text-slate-500">Endscreen CTA</p>
                </div>
              </div>
            </div>

            {/* Peak Performance gauge/clock (1 Column) */}
            <div className="rounded-2xl border border-white/10 bg-[var(--color-surface)]/50 p-5 flex flex-col justify-between">
              <div>
                <h3 className="text-sm font-semibold text-white">Peak Performance Day</h3>
                <p className="text-[11px] text-slate-500">Highest daily view count since publish</p>
              </div>

              <div className="my-6 text-center space-y-3">
                <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-full border-4 border-cyan-500/20 bg-cyan-500/5 text-cyan-300 shadow-lg shadow-cyan-500/5 relative">
                  <Clock className="h-10 w-10 absolute animate-pulse text-cyan-400" />
                </div>
                <div>
                  <p className="text-2xl font-extrabold text-white">{analytics.peakTime}</p>
                  <p className="text-[10px] text-slate-400 font-medium">Avg views/hr on peak day</p>
                </div>
              </div>

              {/* Peak Velocity Comparison */}
              <div className="space-y-3 border-t border-white/5 pt-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400 flex items-center gap-1">
                    <span className="h-1.5 w-1.5 rounded-full bg-cyan-400"></span>
                    Peak Velocity:
                  </span>
                  <span className="font-bold text-white font-mono">{analytics.viewsAtPeak} views/min</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400 flex items-center gap-1">
                    <span className="h-1.5 w-1.5 rounded-full bg-slate-500"></span>
                    Current Velocity:
                  </span>
                  <span className="font-bold text-slate-300 font-mono">{analytics.viewsNow} views/min</span>
                </div>
                
                {/* Progress bar comparison */}
                <div className="h-1.5 w-full bg-white/5 rounded-full overflow-hidden">
                  <div 
                    className="h-full bg-gradient-to-r from-cyan-500 to-cyan-300 rounded-full"
                    style={{ width: `${Math.min((analytics.viewsNow / analytics.viewsAtPeak) * 100, 100)}%` }}
                  />
                </div>
                <p className="text-[9px] text-slate-500 text-right">
                  Running at {Math.round((analytics.viewsNow / analytics.viewsAtPeak) * 100)}% of peak velocity
                </p>
              </div>
            </div>

            {/* Demographics - Countries (1.5 columns on larger screens) */}
            <div className="rounded-2xl border border-white/10 bg-[var(--color-surface)]/50 p-5 space-y-4 lg:col-span-1">
              <div>
                <h3 className="text-sm font-semibold text-white">Geographic Reach</h3>
                <p className="text-[11px] text-slate-500">Top viewer countries by percentage</p>
              </div>

              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart 
                    data={analytics.countries} 
                    layout="vertical"
                    margin={{ top: 5, right: 15, left: 10, bottom: 5 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#ffffff08" horizontal={false} />
                    <XAxis type="number" stroke="#475569" fontSize={9} tickFormatter={(val) => `${val}%`} />
                    <YAxis 
                      type="category" 
                      dataKey="country" 
                      stroke="#94a3b8" 
                      fontSize={10} 
                      width={75}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{ background: "#12151c", border: "1px solid #242a38", borderRadius: 12 }}
                      labelStyle={{ color: "#94a3b8" }}
                      itemStyle={{ color: "#a78bfa", fontWeight: "bold" }}
                      formatter={(value) => [`${value}% of Audience`]}
                    />
                    <Bar dataKey="percentage" radius={[0, 4, 4, 0]}>
                      {analytics.countries.map((_, index) => (
                        <Cell key={`cell-${index}`} fill={colors[index % colors.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Demographics - Age Brackets (1.5 columns on larger screens) */}
            <div className="rounded-2xl border border-white/10 bg-[var(--color-surface)]/50 p-5 space-y-4 lg:col-span-1">
              <div>
                <h3 className="text-sm font-semibold text-white">Audience Age Groups</h3>
                <p className="text-[11px] text-slate-500">Viewer age brackets distribution</p>
              </div>

              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analytics.ageGroups} margin={{ top: 10, right: 10, left: -25, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#ffffff08" vertical={false} />
                    <XAxis dataKey="age" stroke="#94a3b8" fontSize={9} />
                    <YAxis stroke="#475569" fontSize={9} tickFormatter={(val) => `${val}%`} />
                    <Tooltip
                      contentStyle={{ background: "#12151c", border: "1px solid #242a38", borderRadius: 12 }}
                      labelStyle={{ color: "#94a3b8" }}
                      itemStyle={{ color: "#22d3ee", fontWeight: "bold" }}
                      formatter={(value) => [`${value}% of Viewers`]}
                    />
                    <Bar dataKey="percentage" fill="#a78bfa" radius={[4, 4, 0, 0]}>
                      {analytics.ageGroups.map((_, index) => (
                        <Cell key={`cell-${index}`} fill={index === 2 || index === 1 ? "#22d3ee" : "#a78bfa"} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Hourly View Velocity (1 Column) */}
            <div className="rounded-2xl border border-white/10 bg-[var(--color-surface)]/50 p-5 space-y-4 lg:col-span-1">
              <div>
                <h3 className="text-sm font-semibold text-white">Weekly View Trend</h3>
                <p className="text-[11px] text-slate-500">Daily views over the last 7 days</p>
              </div>

              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analytics.hourlyViews} margin={{ top: 10, right: 5, left: -25, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#ffffff05" vertical={false} />
                    <XAxis dataKey="hour" stroke="#475569" fontSize={8} />
                    <YAxis stroke="#475569" fontSize={8} />
                    <Tooltip
                      contentStyle={{ background: "#12151c", border: "1px solid #242a38", borderRadius: 12 }}
                      labelStyle={{ color: "#94a3b8" }}
                      itemStyle={{ color: "#f43f5e", fontWeight: "bold" }}
                      formatter={(value) => [`${value} views`]}
                    />
                    <Bar dataKey="views" fill="#f43f5e" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

          </div>

        </div>
      )}
    </div>
  );
}
