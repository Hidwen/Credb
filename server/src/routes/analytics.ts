import { Router } from "express";
import { requireAuth, isPremium, type AuthedRequest } from "../middleware/auth.js";
import { prisma } from "../db.js";
import {
  fetchAnalyticsOverview,
  buildChannelReport,
  fetchDataApiOverviewFallback,
  fetchVideoAnalytics,
} from "../youtube/analyticsData.js";
import {
  generateChannelReport,
  generateReport,
  getCachedReportOrNull,
  getLatestAnalyticsSnapshot,
  storeAnalyticsSnapshot,
  tryLockReportRefresh,
  upsertReportCache,
} from "../services/nvidiaThiva.js";

type NotificationSeed = {
  type: string;
  title: string;
  body: string;
  meta: Record<string, unknown>;
};

export const analyticsRouter = Router();
const notificationModel = (prisma as any).notification;

function youtubeRequired(
  res: { status: (n: number) => { json: (b: unknown) => void } },
  linked: boolean,
) {
  if (!linked) {
    res.status(400).json({
      error: "youtube_not_linked",
      message: "Link your YouTube channel in Link before using Analysis or Report.",
    });
    return false;
  }
  return true;
}

analyticsRouter.get("/overview", requireAuth, async (req: AuthedRequest, res) => {
  if (!youtubeRequired(res, Boolean(req.user!.youtubeRefreshToken))) return;

  const token = req.user!.youtubeRefreshToken!;
  try {
    const data = await fetchAnalyticsOverview(token);
    void storeAnalyticsSnapshot({
      userId: req.user!.id,
      scope: "channel",
      scopeId: req.user!.youtubeChannelId ?? "channel",
      payload: data,
      source: data.source,
    });
    return res.json(data);
  } catch (err) {
    console.error("[analytics] overview", err);
    try {
      const fallback = await fetchDataApiOverviewFallback(token);
      void storeAnalyticsSnapshot({
        userId: req.user!.id,
        scope: "channel",
        scopeId: req.user!.youtubeChannelId ?? "channel",
        payload: fallback,
        source: fallback.source,
      });
      return res.json(fallback);
    } catch (fallbackErr) {
      console.error("[analytics] overview fallback", fallbackErr);
      res.status(502).json({
        error: "analytics_unavailable",
        message:
          "Could not load YouTube Analytics. Re-link your channel (Link → Unlink → Link) to grant analytics permissions.",
      });
    }
  }
});

analyticsRouter.get("/report", requireAuth, async (req: AuthedRequest, res) => {
  if (!youtubeRequired(res, Boolean(req.user!.youtubeRefreshToken))) return;

  const token = req.user!.youtubeRefreshToken!;
  try {
    const cached = await getCachedChannelReport(req.user!.id, req.user!.youtubeChannelId ?? "channel");
    if (!cached) return res.json({ report: null, cached: false });
    return res.json({ ...cached, cached: true });
  } catch (err) {
    console.error("[analytics] report", err);
    return res.status(502).json({
      error: "analytics_unavailable",
      message:
        "Could not build report from YouTube Analytics. Re-link your channel to grant yt-analytics.readonly scope.",
    });
  }
});

analyticsRouter.post("/report", requireAuth, async (req: AuthedRequest, res) => {
  if (!isPremium(req.user!)) {
    return res.status(402).json({ error: "premium_required" });
  }
  if (!youtubeRequired(res, Boolean(req.user!.youtubeRefreshToken))) return;

  const userId = req.user!.id;
  const scopeId = req.user!.youtubeChannelId ?? "channel";
  const token = req.user!.youtubeRefreshToken!;
  try {
    const cached = await getCachedChannelReport(userId, scopeId);
    if (cached) return res.json({ ...cached, cached: true });
    const payload = await generateChannelReportFromToken({ token, userId, scopeId, channelTitle: req.user?.youtubeChannelTitle });
    return res.json({ ...payload, cached: false });
  } catch (err) {
    console.error("[analytics] report generation failed", err);
    return res.status(502).json({ error: "analytics_unavailable" });
  }
});

analyticsRouter.post("/sync", requireAuth, async (req: AuthedRequest, res) => {
  if (!youtubeRequired(res, Boolean(req.user!.youtubeRefreshToken))) return;

  const token = req.user!.youtubeRefreshToken!;
  const userId = req.user!.id;
  const channelScopeId = req.user!.youtubeChannelId ?? "channel";

  try {
    const overview = await fetchAnalyticsOverview(token).catch(async (err) => {
      console.warn("[analytics] sync overview falling back to Data API", err);
      return fetchDataApiOverviewFallback(token);
    });
    await storeAnalyticsSnapshot({
      userId,
      scope: "channel",
      scopeId: channelScopeId,
      payload: overview,
      source: overview.source,
    });

    const videos = await buildVideoContext(token);
    await storeAnalyticsSnapshot({
      userId,
      scope: "video",
      scopeId: channelScopeId,
      payload: videos,
      source: "youtube_analytics",
    });

    await maybeCreateAchievementNotifications({ userId, token, videos: videos.videos ?? [] });

    return res.json({ ok: true, updatedAt: new Date().toISOString() });
  } catch (err) {
    console.error("[analytics] sync failed", err);
    return res.status(502).json({ error: "analytics_sync_failed" });
  }
});

// GET video-specific deep analytics
analyticsRouter.get("/video/:id", requireAuth, async (req: AuthedRequest, res) => {
  const videoId = req.params.id;
  try {
    const safeVideoId = typeof videoId === "string" ? videoId : videoId?.[0];
    if (!safeVideoId) return res.status(400).json({ error: "invalid_video_id" });
    const data = await fetchVideoAnalytics(safeVideoId, req.user!.youtubeRefreshToken || undefined);
    return res.json(data);
  } catch (err) {
    console.error("[analytics] video analytics fetch failed", err);
    return res.status(500).json({ error: "failed_to_fetch_video_analytics" });
  }
});

// GET video-specific cached AI report
analyticsRouter.get("/video/:id/report", requireAuth, async (req: AuthedRequest, res) => {
  const videoId = req.params.id;
  const userId = req.user!.id;
  const reportType = "video";

  try {
    const safeVideoId = typeof videoId === "string" ? videoId : videoId?.[0];
    if (!safeVideoId) return res.status(400).json({ error: "invalid_video_id" });

    const cached = await getCachedReportOrNull({
      userId,
      videoId: safeVideoId,
      reportType,
      maxAgeMs: 3 * 24 * 60 * 60 * 1000, // 3 days
    });

    if (cached) {
      return res.json({
        report: {
          summary: cached.summary,
          growth: cached.growth,
          improvements: safeParseImprovements(cached.improvements),
          generatedAt: cached.createdAt.toISOString(),
        },
        canRegenerate: false,
      });
    }

    return res.json({ report: null, canRegenerate: true });
  } catch (err) {
    console.error("[analytics] failed to fetch video report", err);
    return res.status(500).json({ error: "failed_to_fetch_video_report" });
  }
});

// POST generate customized AI video report
analyticsRouter.post("/video/:id/report", requireAuth, async (req: AuthedRequest, res) => {
  const videoId = req.params.id;
  const userId = req.user!.id;
  const reportType = "video";

  try {
    const safeVideoId = typeof videoId === "string" ? videoId : videoId?.[0];
    if (!safeVideoId) return res.status(400).json({ error: "invalid_video_id" });

    // Enforce 3-day regeneration limit
    const cached = await getCachedReportOrNull({
      userId,
      videoId: safeVideoId,
      reportType,
      maxAgeMs: 3 * 24 * 60 * 60 * 1000, // 3 days
    });

    if (cached) {
      return res.status(403).json({
        error: "already_generated",
        message: "You can only generate a report for this video once every 3 days.",
      });
    }

    const premium = isPremium(req.user!);
    if (!premium) {
      // Check Device/IP limits
      const limitCheck = await checkCreditLimits(req, "report");
      if (!limitCheck.ok) {
        return res.status(429).json({
          error: limitCheck.error,
          message: limitCheck.message,
        });
      }

      // Check User Limit
      const existingFree = await prisma.user.findUnique({
        where: { id: userId },
        select: { freeVideoReportUsedAt: true },
      });
      if (existingFree?.freeVideoReportUsedAt) {
        const diff = Date.now() - existingFree.freeVideoReportUsedAt.getTime();
        const oneDayMs = 24 * 60 * 60 * 1000;
        if (diff < oneDayMs) {
          const remainMs = oneDayMs - diff;
          const remainHrs = Math.ceil(remainMs / (60 * 60 * 1000));
          return res.status(429).json({
            error: "free_video_report_daily_limit",
            message: `Free tier users get 1 video report per day. Try again in ${remainHrs} hours or upgrade to Premium.`,
          });
        }
      }

      // Consume limits
      await consumeCredit(req, "report");
      await prisma.user.update({
        where: { id: userId },
        data: {
          freeVideoReportUsedAt: new Date(),
          freeVideoReportVideoId: safeVideoId,
        },
      });
    }

    const data = await fetchVideoAnalytics(safeVideoId, req.user!.youtubeRefreshToken || undefined);
    const isShort = data.title.toLowerCase().includes("short") || data.title.toLowerCase().includes("#shorts");

    const analyticsSummaryCompact = [
      `title=${data.title}`,
      `format=${isShort ? "short" : "long"}`,
      `views=${data.views}, likes=${data.likes}, comments=${data.comments}`,
      `revenue_usd=${data.estimatedRevenueUsd.toFixed(2)}, rpm=${data.rpm.toFixed(2)}, cpm=${data.cpm.toFixed(2)}`,
      `retention=${data.averageViewPercentage}% avg_view_dur=${data.averageViewDuration}`,
      `peak=${data.peakTime} viewsAtPeak=${data.viewsAtPeak}/min viewsNow=${data.viewsNow}/h`,
      `top_countries=${data.countries.map((c) => `${c.country}:${c.percentage}%`).slice(0, 5).join(",")}`,
      `top_ages=${data.ageGroups.map((a) => `${a.age}:${a.percentage}%`).slice(0, 5).join(",")}`,
    ].join("; ");

    const payload = await generateReport({
      analyticsSummaryCompact,
      videoTitle: data.title,
      isShort,
    });

    await upsertReportCache({
      userId,
      videoId: safeVideoId,
      reportType,
      payload,
      source: "nvidia",
    });

    return res.json({
      report: {
        summary: payload.executiveSummary,
        growth: payload.growthOpportunities.join("\n"),
        improvements: payload.contentRecommendations,
        generatedAt: new Date().toISOString(),
      },
      canRegenerate: false,
    });
  } catch (err) {
    console.error("[analytics] failed to generate video report", err);
    return res.status(500).json({ error: "failed_to_generate_video_report" });
  }
});

// GET channel-specific cached report
analyticsRouter.get("/channel/report", requireAuth, async (req: AuthedRequest, res) => {
  if (!isPremium(req.user!)) {
    return res.status(402).json({ error: "premium_required" });
  }
  if (!youtubeRequired(res, Boolean(req.user!.youtubeRefreshToken))) return;

  const userId = req.user!.id;
  const scopeId = req.user!.youtubeChannelId ?? "channel";
  const reportType = "channel_v2";

  try {
    const cached = await getCachedReportOrNull({
      userId,
      videoId: scopeId,
      reportType,
      maxAgeMs: 30 * 24 * 60 * 60 * 1000, // 30 days
    });

    if (cached) {
      const ageMs = Date.now() - cached.createdAt.getTime();
      const canRegenerate = ageMs >= 30 * 24 * 60 * 60 * 1000;
      return res.json({
        report: {
          summary: cached.summary,
          growth: cached.growth,
          improvements: safeParseImprovements(cached.improvements),
          generatedAt: cached.createdAt.toISOString(),
        },
        canRegenerate,
      });
    }

    return res.json({ report: null, canRegenerate: true });
  } catch (err) {
    console.error("[analytics] failed to fetch channel report", err);
    return res.status(500).json({ error: "failed_to_fetch_channel_report" });
  }
});

// POST generate/refresh channel AI report
analyticsRouter.post("/channel/report", requireAuth, async (req: AuthedRequest, res) => {
  if (!isPremium(req.user!)) {
    return res.status(402).json({ error: "premium_required" });
  }
  if (!youtubeRequired(res, Boolean(req.user!.youtubeRefreshToken))) return;

  const userId = req.user!.id;
  const scopeId = req.user!.youtubeChannelId ?? "channel";
  const token = req.user!.youtubeRefreshToken!;
  const reportType = "channel_v2";

  try {
    // Enforce 30-day regeneration limit
    const cached = await getCachedReportOrNull({
      userId,
      videoId: scopeId,
      reportType,
      maxAgeMs: 30 * 24 * 60 * 60 * 1000, // 30 days
    });

    if (cached) {
      return res.status(403).json({
        error: "already_generated",
        message: "You can only generate a channel report once every 30 days.",
      });
    }

    let analyticsSnapshot = await getLatestAnalyticsSnapshot<any>({
      userId,
      scope: "channel",
      scopeId,
    });
    let videoSnapshot = await getLatestAnalyticsSnapshot<any>({
      userId,
      scope: "video",
      scopeId,
    });

    if (!analyticsSnapshot || !videoSnapshot) {
      const overview = await fetchAnalyticsOverview(token).catch(async (err) => {
        console.warn("[analytics] channel report overview falling back to Data API", err);
        return fetchDataApiOverviewFallback(token);
      });
      const videos = await buildVideoContext(token);
      await storeAnalyticsSnapshot({ userId, scope: "channel", scopeId, payload: overview, source: overview.source });
      await storeAnalyticsSnapshot({ userId, scope: "video", scopeId, payload: videos, source: "youtube_analytics" });
      analyticsSnapshot = overview;
      videoSnapshot = videos;
    }

    const analyticsSummaryCompact =
      analyticsSnapshot
        ? [
            `platform=${analyticsSnapshot.platform ?? "youtube"}`,
            `estimatedRevenueUsd=${analyticsSnapshot.estimatedRevenueUsd ?? 0}`,
            `audienceRetentionAvg=${analyticsSnapshot.audienceRetentionAvg ?? 0}`,
            `series=${JSON.stringify(analyticsSnapshot.series ?? [])}`,
          ].join("; ")
        : "No compact analytics snapshot available yet.";

    const videoSummaryCompact = videoSnapshot?.videos?.length
      ? JSON.stringify(videoSnapshot.videos.slice(0, 6))
      : "No compact per-video snapshot available yet.";

    const payload = await generateChannelReport({
      analyticsSummaryCompact,
      videoSummaryCompact,
      channelTitle: req.user?.youtubeChannelTitle,
    });

    await upsertReportCache({
      userId,
      videoId: scopeId,
      reportType,
      payload: {
        executiveSummary: payload.executiveSummary,
        growthOpportunities: [payload.analyticsExplanation, ...payload.growthOpportunities].filter(Boolean),
        contentRecommendations: payload.contentRecommendations,
      },
      source: "nvidia",
    });

    return res.json({
      report: {
        summary: payload.executiveSummary,
        growth: payload.analyticsExplanation,
        improvements: payload.contentRecommendations,
        generatedAt: new Date().toISOString(),
      },
      canRegenerate: false,
    });
  } catch (err) {
    console.error("[analytics] channel AI report generation failed", err);
    return res.status(502).json({ error: "channel_report_failed" });
  }
});

function safeParseImprovements(s: string): string[] {
  try {
    const v = JSON.parse(s);
    if (Array.isArray(v)) return v.map((x) => String(x));
  } catch {
    // ignore
  }
  return typeof s === "string" ? s.split(/\r?\n/).map((x) => x.trim()).filter(Boolean) : [];
}

async function buildVideoContext(refreshToken: string) {
  const { youtubeDataClient } = await import("../youtube/client.js");
  const yt = youtubeDataClient(refreshToken);
  const list = await yt.search.list({
    part: ["snippet"],
    forMine: true,
    type: ["video"],
    order: "date",
    maxResults: 6,
  });
  const ids = list.data.items?.map((it) => it.id?.videoId).filter((id): id is string => Boolean(id)) ?? [];
  const statsById = new Map<string, any>();
  if (ids.length > 0) {
    const stats = await yt.videos.list({ part: ["snippet", "statistics"], id: ids });
    for (const v of stats.data.items ?? []) {
      if (!v.id) continue;
      statsById.set(v.id, {
        id: v.id,
        title: v.snippet?.title ?? "",
        publishedAt: v.snippet?.publishedAt ?? "",
        views: Number(v.statistics?.viewCount ?? 0) || 0,
        likes: Number(v.statistics?.likeCount ?? 0) || 0,
        comments: Number(v.statistics?.commentCount ?? 0) || 0,
      });
    }
  }

  return {
    updatedAt: new Date().toISOString(),
    videos: ids.map((id) => statsById.get(id)).filter(Boolean),
  };
}

async function getCachedChannelReport(userId: string, scopeId: string) {
  const cached = await getCachedReportOrNull({
    userId,
    videoId: scopeId,
    reportType: "channel_v2",
    maxAgeMs: 30 * 24 * 60 * 60 * 1000,
  });
  if (!cached) return null;
  return {
    summary: cached.summary,
    growth: cached.growth,
    improvements: safeParseImprovements(cached.improvements),
    source: cached.source ?? "cached",
    generatedAt: cached.createdAt.toISOString(),
  };
}

async function generateChannelReportFromToken(args: { token: string; userId: string; scopeId: string; channelTitle?: string | null }) {
  const analyticsSnapshot = await getLatestAnalyticsSnapshot<any>({ userId: args.userId, scope: "channel", scopeId: args.scopeId });
  const videoSnapshot = await getLatestAnalyticsSnapshot<any>({ userId: args.userId, scope: "video", scopeId: args.scopeId });
  const analyticsSummaryCompact = analyticsSnapshot
    ? [
        `platform=${analyticsSnapshot.platform ?? "youtube"}`,
        `estimatedRevenueUsd=${analyticsSnapshot.estimatedRevenueUsd ?? 0}`,
        `audienceRetentionAvg=${analyticsSnapshot.audienceRetentionAvg ?? 0}`,
        `series=${JSON.stringify(analyticsSnapshot.series ?? [])}`,
      ].join("; ")
    : "No compact analytics snapshot available yet.";
  const videoSummaryCompact = videoSnapshot?.videos?.length ? JSON.stringify(videoSnapshot.videos.slice(0, 6)) : "No compact per-video snapshot available yet.";
  const payload = await generateChannelReport({
    analyticsSummaryCompact,
    videoSummaryCompact,
    channelTitle: args.channelTitle,
  });
  await upsertReportCache({
    userId: args.userId,
    videoId: args.scopeId,
    reportType: "channel_v2",
    payload: {
      executiveSummary: payload.executiveSummary,
      growthOpportunities: [payload.analyticsExplanation, ...payload.growthOpportunities].filter(Boolean),
      contentRecommendations: payload.contentRecommendations,
    },
    source: "nvidia",
  });
  return {
    summary: payload.executiveSummary,
    growth: payload.analyticsExplanation,
    improvements: payload.contentRecommendations,
    report: payload,
    source: "nvidia",
    generatedAt: new Date().toISOString(),
  };
}

async function maybeCreateAchievementNotifications(args: { userId: string; token: string; videos: { id: string; title: string; views: number; likes: number; comments: number }[] }) {
  const { userId, token, videos } = args;
  const { youtubeDataClient } = await import("../youtube/client.js");
  const yt = youtubeDataClient(token);

  const existing = await notificationModel.findMany({ where: { userId }, select: { meta: true } });
  const seen = new Set(existing.map((n: any) => String((safeParseJson(n.meta)?.key ?? ""))));
  const seeds: NotificationSeed[] = [];

  for (const v of videos.slice(0, 10)) {
    const viewMilestone = milestone(v.views, [1000, 10000, 20000, 30000, 40000, 50000, 100000, 250000, 500000, 1000000]);
    if (viewMilestone) {
      const key = `video:${v.id}:views:${viewMilestone}`;
      if (!seen.has(key)) {
        seeds.push({
          type: "video_views",
          title: `Congratulations on ${viewMilestone.toLocaleString()} views`,
          body: `Your video "${v.title}" just crossed ${viewMilestone.toLocaleString()} views.`,
          meta: { key, videoId: v.id, threshold: viewMilestone, metric: "views" },
        });
        seen.add(key);
      }
    }
    const likeMilestone = milestone(v.likes, [100, 1000, 5000, 10000, 20000, 50000]);
    if (likeMilestone) {
      const key = `video:${v.id}:likes:${likeMilestone}`;
      if (!seen.has(key)) {
        seeds.push({
          type: "video_likes",
          title: `Nice engagement on ${likeMilestone.toLocaleString()} likes`,
          body: `Your video "${v.title}" just hit ${likeMilestone.toLocaleString()} likes.`,
          meta: { key, videoId: v.id, threshold: likeMilestone, metric: "likes" },
        });
        seen.add(key);
      }
    }
    const commentMilestone = milestone(v.comments, [10, 50, 100, 250, 500, 1000]);
    if (commentMilestone) {
      const key = `video:${v.id}:comments:${commentMilestone}`;
      if (!seen.has(key)) {
        seeds.push({
          type: "video_comments",
          title: `Comments are growing`,
          body: `Your video "${v.title}" just reached ${commentMilestone.toLocaleString()} comments.`,
          meta: { key, videoId: v.id, threshold: commentMilestone, metric: "comments" },
        });
        seen.add(key);
      }
    }
  }

  try {
    const channel = await yt.channels.list({ part: ["statistics"], mine: true });
    const subs = Number(channel.data.items?.[0]?.statistics?.subscriberCount ?? 0) || 0;
    const subMilestone = milestone(subs, [100, 500, 1000, 5000, 10000, 50000, 100000, 250000, 500000, 1000000]);
    if (subMilestone) {
      const key = `channel:subs:${subMilestone}`;
      if (!seen.has(key)) {
        seeds.push({
          type: "subscriber_milestone",
          title: `Subscriber milestone reached`,
          body: `You just crossed ${subMilestone.toLocaleString()} subscribers.`,
          meta: { key, threshold: subMilestone, metric: "subscribers" },
        });
      }
    }
  } catch (err) {
    console.warn("[analytics] subscriber milestone fetch failed", err);
  }

  if (seeds.length > 0) {
    for (const s of seeds) {
      await notificationModel.create({
        data: {
          userId,
          type: s.type,
          title: s.title,
          body: s.body,
          meta: JSON.stringify(s.meta),
        },
      });
    }
  }
}

function milestone(value: number, thresholds: number[]) {
  const sorted = [...thresholds].sort((a, b) => a - b);
  return sorted.find((t) => value >= t) ?? null;
}

function safeParseJson(value: string | null) {
  if (!value) return null;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}
