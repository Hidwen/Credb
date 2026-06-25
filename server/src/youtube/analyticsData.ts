import { youtubeAnalyticsClient, youtubeDataClient } from "./client.js";

type AnalyticsReport = {
  columnHeaders?: { name?: string | null }[] | null;
  rows?: (string | number | null)[][] | null;
};

function formatDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function dayLabel(isoDay: string): string {
  const d = new Date(`${isoDay}T12:00:00Z`);
  return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d.getUTCDay()] ?? isoDay;
}

function parseReportTable(data: AnalyticsReport | undefined) {
  const headers = data?.columnHeaders?.map((h) => h.name ?? "") ?? [];
  const rows =
    data?.rows?.map((row) => {
      const obj: Record<string, string> = {};
      headers.forEach((name, i) => {
        obj[name] = String(row[i] ?? "");
      });
      return obj;
    }) ?? [];
  return { headers, rows };
}

function num(v: string | undefined): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

export async function fetchAnalyticsOverview(refreshToken: string) {
  const ya = youtubeAnalyticsClient(refreshToken);
  const end = new Date();
  const start = new Date(end);
  start.setUTCDate(end.getUTCDate() - 6);

  const startDate = formatDate(start);
  const endDate = formatDate(end);

  const [daily, revenue, retention] = await Promise.all([
    ya.reports.query({
      ids: "channel==MINE",
      startDate,
      endDate,
      metrics: "views",
      dimensions: "day",
      sort: "day",
    }),
    ya.reports
      .query({
        ids: "channel==MINE",
        startDate,
        endDate,
        metrics: "estimatedRevenue",
      })
      .catch(() => null),
    ya.reports
      .query({
        ids: "channel==MINE",
        startDate,
        endDate,
        metrics: "averageViewPercentage",
      })
      .catch(() => null),
  ]);

  const { rows } = parseReportTable(daily.data);
  const series = rows.map((r) => {
    const views = num(r.views);
    return { label: dayLabel(r.day), views, ctr: 0 };
  });

  const revenueRows = parseReportTable(revenue?.data ?? undefined).rows;
  const estimatedRevenueUsd = revenueRows.reduce((sum, r) => sum + num(r.estimatedRevenue), 0);

  const retentionRows = parseReportTable(retention?.data ?? undefined).rows;
  const retentionRaw = retentionRows.length
    ? retentionRows.reduce((sum, r) => sum + num(r.averageViewPercentage), 0) / retentionRows.length
    : 0;
  const audienceRetentionAvg = retentionRaw > 1 ? retentionRaw / 100 : retentionRaw;

  return {
    platform: "youtube" as const,
    series,
    estimatedRevenueUsd: Math.round(estimatedRevenueUsd * 100) / 100,
    audienceRetentionAvg: Math.round(audienceRetentionAvg * 1000) / 1000,
    source: "youtube_analytics" as const,
  };
}

export async function buildChannelReport(refreshToken: string) {
  const ya = youtubeAnalyticsClient(refreshToken);
  const yt = youtubeDataClient(refreshToken);

  const end = new Date();
  const start14 = new Date(end);
  start14.setUTCDate(end.getUTCDate() - 13);
  const start28 = new Date(end);
  start28.setUTCDate(end.getUTCDate() - 27);

  const [daily14, topVideos] = await Promise.all([
    ya.reports.query({
      ids: "channel==MINE",
      startDate: formatDate(start14),
      endDate: formatDate(end),
      metrics: "views,estimatedMinutesWatched,likes,comments",
      dimensions: "day",
      sort: "day",
    }),
    ya.reports.query({
      ids: "channel==MINE",
      startDate: formatDate(start28),
      endDate: formatDate(end),
      metrics: "views",
      dimensions: "video",
      sort: "-views",
      maxResults: 5,
    }),
  ]);

  const dayRows = parseReportTable(daily14.data).rows;
  const last7 = dayRows.slice(-7);
  const prior7 = dayRows.slice(0, Math.max(0, dayRows.length - 7));

  const lastViews = last7.reduce((s, r) => s + num(r.views), 0);
  const priorViews = prior7.reduce((s, r) => s + num(r.views), 0);
  const growthPct =
    priorViews > 0 ? Math.round(((lastViews - priorViews) / priorViews) * 1000) / 10 : lastViews > 0 ? 100 : 0;

  const videoRows = parseReportTable(topVideos.data).rows;
  const videoIds = videoRows.map((r) => r.video).filter(Boolean);
  const titles = new Map<string, string>();
  if (videoIds.length > 0) {
    const meta = await yt.videos.list({ part: ["snippet"], id: videoIds });
    for (const v of meta.data.items ?? []) {
      if (v.id) titles.set(v.id, v.snippet?.title ?? v.id);
    }
  }

  const topList = videoRows.slice(0, 3).map((r, i) => {
    const id = r.video;
    const title = titles.get(id) ?? `Video ${i + 1}`;
    return { title, views: num(r.views) };
  });

  const totalMinutes = last7.reduce((s, r) => s + num(r.estimatedMinutesWatched), 0);
  const growth =
    growthPct >= 0
      ? `+${growthPct}% views vs the previous 7 days (${lastViews.toLocaleString()} vs ${priorViews.toLocaleString()}).`
      : `${growthPct}% views vs the previous 7 days (${lastViews.toLocaleString()} vs ${priorViews.toLocaleString()}).`;

  const summaryParts = [
    `Last 7 days: ${lastViews.toLocaleString()} views and ${Math.round(totalMinutes).toLocaleString()} minutes watched.`,
  ];
  if (topList[0]) {
    summaryParts.push(`Top performer: “${topList[0].title}” with ${topList[0].views.toLocaleString()} views (28-day window).`);
  }

  const improvements: string[] = [];
  if (growthPct < 0) {
    improvements.push("Views dipped week over week — refresh thumbnails and test a stronger title on the next upload.");
  } else if (growthPct > 10) {
    improvements.push("Momentum is up — double down on the format of your best recent video while it's working.");
  }
  if (topList.length >= 2 && topList[0].views > topList[1].views * 2) {
    improvements.push("One video is carrying most views — create a follow-up or Short that points to the same topic.");
  }
  improvements.push("Pin a comment with one clear CTA within the first hour of publishing.");
  improvements.push("Batch two Shorts from your next long-form topic to compound reach.");

  return {
    summary: summaryParts.join(" "),
    improvements: improvements.slice(0, 5),
    growth,
    source: "youtube_analytics" as const,
    stats: { lastViews, priorViews, growthPct, topVideos: topList },
  };
}

/** Fallback when Analytics API is unavailable — totals from video statistics only. */
export async function fetchDataApiOverviewFallback(refreshToken: string) {
  const yt = youtubeDataClient(refreshToken);
  const search = await yt.search.list({
    part: ["snippet"],
    forMine: true,
    type: ["video"],
    maxResults: 50,
    order: "date",
  });
  const ids =
    search.data.items?.map((it) => it.id?.videoId).filter((id): id is string => Boolean(id)) ?? [];
  if (ids.length === 0) {
    return {
      platform: "youtube" as const,
      series: [] as { label: string; views: number; ctr: number }[],
      estimatedRevenueUsd: 0,
      audienceRetentionAvg: 0,
      source: "youtube_data_limited" as const,
    };
  }

  const stats = await yt.videos.list({ part: ["statistics", "snippet"], id: ids });
  let totalViews = 0;
  const byDay = new Map<string, number>();

  for (const v of stats.data.items ?? []) {
    const views = num(v.statistics?.viewCount ?? "0");
    totalViews += views;
    const day = (v.snippet?.publishedAt ?? "").slice(0, 10);
    if (day) byDay.set(day, (byDay.get(day) ?? 0) + views);
  }

  const series = [...byDay.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-7)
    .map(([day, views]) => ({ label: dayLabel(day), views, ctr: 0 }));

  return {
    platform: "youtube" as const,
    series,
    estimatedRevenueUsd: 0,
    audienceRetentionAvg: 0,
    source: "youtube_data_limited" as const,
    note: "Daily Analytics API data unavailable. Re-link YouTube with analytics scopes enabled.",
  };
}

export type VideoAnalytics = {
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

const regionNames = new Intl.DisplayNames(["en"], { type: "region" });

function countryLabel(code: string): string {
  try {
    return regionNames.of(code.toUpperCase()) ?? code;
  } catch {
    return code;
  }
}

function parseIsoDurationSeconds(iso: string | null | undefined): number {
  if (!iso) return 0;
  const m = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!m) return 0;
  return (Number(m[1] ?? 0) * 3600) + (Number(m[2] ?? 0) * 60) + Number(m[3] ?? 0);
}

function formatDurationSeconds(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${m}m ${sec}s`;
}

function pctShare(part: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((part / total) * 1000) / 10;
}

function normalizeRetentionPct(v: number): number {
  if (v <= 1) return Math.round(v * 1000) / 10;
  return Math.round(v * 10) / 10;
}

function normalizeViewPct(v: number): number {
  if (v <= 1) return Math.round(v * 1000) / 10;
  return Math.round(v * 10) / 10;
}

const AGE_BUCKET: Record<string, string> = {
  "age13-17": "13-17",
  "age18-24": "18-24",
  "age25-34": "25-34",
  "age35-44": "35-44",
  "age45-54": "45+",
  "age55-64": "45+",
  "age65-": "45+",
};

function mapAgeGroups(rows: Record<string, string>[]): { age: string; percentage: number }[] {
  const totals = new Map<string, number>();
  let sum = 0;
  for (const r of rows) {
    const label = AGE_BUCKET[r.ageGroup] ?? r.ageGroup.replace(/^age/, "");
    const views = num(r.views);
    totals.set(label, (totals.get(label) ?? 0) + views);
    sum += views;
  }
  const order = ["13-17", "18-24", "25-34", "35-44", "45+"];
  return order
    .filter((age) => totals.has(age))
    .map((age) => ({ age, percentage: pctShare(totals.get(age)!, sum) }));
}

function downsampleRetention(
  points: { second: number; retention: number }[],
  target = 12,
): { second: number; retention: number }[] {
  if (points.length <= target) return points;
  const out: { second: number; retention: number }[] = [];
  for (let i = 0; i < target; i++) {
    const idx = Math.round((i / (target - 1)) * (points.length - 1));
    out.push(points[idx]);
  }
  return out;
}

async function yaQuery(
  ya: ReturnType<typeof youtubeAnalyticsClient>,
  params: Record<string, string | number | undefined>,
) {
  try {
    const resp = await ya.reports.query(params);
    return parseReportTable(resp.data);
  } catch (err) {
    console.warn("[analyticsData] query failed", params.metrics, err);
    return { headers: [] as string[], rows: [] as Record<string, string>[] };
  }
}

// NOTE: Prototype cleanup: removed mock analytics generation.
// If live analytics can’t be fetched, callers should handle the error gracefully.


export async function fetchVideoAnalytics(videoId: string, refreshToken?: string): Promise<VideoAnalytics> {
  // Prototype cleanup: mock analytics removed.
  if (videoId.startsWith("mock")) {
    throw new Error("mock_video_analytics_removed");
  }

  if (!refreshToken) {
    throw new Error("youtube_not_linked");
  }


  const yt = youtubeDataClient(refreshToken);
  const ya = youtubeAnalyticsClient(refreshToken);

  const metaResp = await yt.videos.list({
    part: ["snippet", "statistics", "contentDetails"],
    id: [videoId],
  });
  const item = metaResp.data.items?.[0];
  if (!item) {
    throw new Error("video_not_found");
  }

  const title = item.snippet?.title ?? "Untitled Video";
  const thumbnail =
    item.snippet?.thumbnails?.medium?.url ?? item.snippet?.thumbnails?.high?.url ?? "";
  const views = num(item.statistics?.viewCount ?? "0");
  const likes = num(item.statistics?.likeCount ?? "0");
  const comments = num(item.statistics?.commentCount ?? "0");
  const publishedAt = item.snippet?.publishedAt ?? new Date().toISOString();
  const durationSec = parseIsoDurationSeconds(item.contentDetails?.duration ?? undefined);

  const published = new Date(publishedAt);
  const end = new Date();
  const startDate = formatDate(published);
  const endDate = formatDate(end);
  const filters = `video==${videoId}`;
  const base = { ids: "channel==MINE", startDate, endDate, filters };

  const [core, countriesR, ageR, retentionR, dailyR, revenueR] = await Promise.all([
    yaQuery(ya, {
      ...base,
      metrics:
        "views,likes,comments,averageViewDuration,averageViewPercentage,impressions,impressionClickThroughRate",
    }),
    yaQuery(ya, { ...base, metrics: "views", dimensions: "country", sort: "-views", maxResults: 10 }),
    yaQuery(ya, { ...base, metrics: "views", dimensions: "ageGroup", sort: "-views", maxResults: 10 }),
    yaQuery(ya, {
      ...base,
      metrics: "audienceWatchRatio",
      dimensions: "elapsedVideoTimeRatio",
      sort: "elapsedVideoTimeRatio",
      maxResults: 200,
    }),
    yaQuery(ya, { ...base, metrics: "views", dimensions: "day", sort: "day", maxResults: 28 }),
    yaQuery(ya, { ...base, metrics: "estimatedRevenue,cpm,playbackBasedCpm" }),
  ]);

  const coreRow = core.rows[0] ?? {};
  const analyticsViews = num(coreRow.views) || views;
  const avgDurSec = num(coreRow.averageViewDuration);
  const avgViewPct = normalizeViewPct(num(coreRow.averageViewPercentage));
  const impressions = num(coreRow.impressions);
  const ctrRaw = num(coreRow.impressionClickThroughRate);
  const ctr =
    ctrRaw > 0
      ? normalizeViewPct(ctrRaw)
      : impressions > 0
        ? Math.round((analyticsViews / impressions) * 10000) / 100
        : 0;

  const revenueRow = revenueR.rows[0] ?? {};
  const estimatedRevenueUsd = Math.round(num(revenueRow.estimatedRevenue) * 100) / 100;
  const cpm = Math.round(num(revenueRow.cpm || revenueRow.playbackBasedCpm) * 100) / 100;
  const rpm =
    analyticsViews > 0 && estimatedRevenueUsd > 0
      ? Math.round((estimatedRevenueUsd / analyticsViews) * 1000 * 100) / 100
      : 0;

  const countryTotal = countriesR.rows.reduce((s, r) => s + num(r.views), 0);
  const countries = countriesR.rows.slice(0, 5).map((r) => ({
    country: countryLabel(r.country),
    percentage: pctShare(num(r.views), countryTotal),
  }));

  const ageGroups = mapAgeGroups(ageR.rows);

  const retentionPoints = retentionR.rows
    .map((r) => {
      const ratio = num(r.elapsedVideoTimeRatio);
      const second = durationSec > 0 ? Math.round(ratio * durationSec) : Math.round(ratio * 600);
      return { second, retention: normalizeRetentionPct(num(r.audienceWatchRatio)) };
    })
    .filter((p) => Number.isFinite(p.retention));
  const retentionCurve =
    retentionPoints.length > 0
      ? downsampleRetention(retentionPoints)
      : [{ second: 0, retention: avgViewPct || 100 }];

  const dailyRows = dailyR.rows;
  const last7 = dailyRows.slice(-7);
  const hourlyViews = last7.map((r) => ({
    hour: dayLabel(r.day),
    views: num(r.views),
  }));

  let peakTime = "—";
  let viewsAtPeak = 0;
  let viewsNow = 0;
  if (dailyRows.length > 0) {
    const peakRow = dailyRows.reduce((best, r) => (num(r.views) > num(best.views) ? r : best), dailyRows[0]);
    const latestRow = dailyRows[dailyRows.length - 1];
    const peakDayViews = num(peakRow.views);
    viewsAtPeak = Math.max(1, Math.round(peakDayViews / 24));
    viewsNow = Math.max(0, Math.round(num(latestRow.views) / 24));
    const peakDate = new Date(`${peakRow.day}T12:00:00Z`);
    peakTime = peakDate.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
  }

  return {
    id: videoId,
    title,
    thumbnail,
    views: analyticsViews,
    likes: num(coreRow.likes) || likes,
    comments: num(coreRow.comments) || comments,
    publishedAt,
    estimatedRevenueUsd,
    rpm,
    cpm,
    ctr,
    averageViewDuration: avgDurSec > 0 ? formatDurationSeconds(avgDurSec) : "—",
    averageViewPercentage: avgViewPct,
    countries,
    ageGroups,
    peakTime,
    viewsAtPeak,
    viewsNow,
    hourlyViews,
    retentionCurve,
    source: "youtube_analytics",
  };
}
