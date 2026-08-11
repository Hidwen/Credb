import { Router } from "express";
import { env } from "../config.js";
import { requireAuth, isPremium, type AuthedRequest } from "../middleware/auth.js";
import { generateChatReply, getLatestAnalyticsSnapshot, shouldBlockThivaMessage } from "../services/nvidiaThiva.js";
import { prisma } from "../db.js";

export const thivaRouter = Router();
const freeIpUsage = new Map<string, { date: string; count: number }>();

function ipKey(req: AuthedRequest) {
  return String(req.ip || req.headers["x-forwarded-for"] || "unknown");
}

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

function limitFreeIp(req: AuthedRequest, limit: number) {
  const key = ipKey(req);
  const day = todayKey();
  const item = freeIpUsage.get(key);
  if (!item || item.date !== day) {
    freeIpUsage.set(key, { date: day, count: 1 });
    return { ok: true as const };
  }
  if (item.count >= limit) return { ok: false as const };
  item.count += 1;
  freeIpUsage.set(key, item);
  return { ok: true as const };
}

function safeReplyForFailure(): string {
  return "Thiva could not generate a response right now. Please try again in a moment.";
}

function isSimpleGreeting(messages: { role: string; content: string }[]): boolean {
  const last = [...messages].reverse().find((m) => m.role === "user");
  const text = String(last?.content ?? "").trim().toLowerCase();
  return /^(hi|hello|hey|yo|sup|hi there|hello there)[!.:,\s]*$/.test(text);
}

function compactSnapshotSummary(snapshot: any, videoSnapshot: any, fallback: string): string {
  if (!snapshot) return fallback;

  return [
    `platform=${snapshot.platform ?? "youtube"}`,
    `estimatedRevenueUsd=${snapshot.estimatedRevenueUsd ?? 0}`,
    `audienceRetentionAvg=${snapshot.audienceRetentionAvg ?? 0}`,
    `series=${JSON.stringify(snapshot.series ?? [])}`,
    videoSnapshot?.videos?.length ? `recentVideos=${JSON.stringify(videoSnapshot.videos.slice(0, 6))}` : "",
    snapshot.note ? `note=${snapshot.note}` : "",
  ]
    .filter(Boolean)
    .join("; ");
}

import { checkCreditLimits, consumeCredit } from "../services/deviceLimit.js";

thivaRouter.post("/chat", requireAuth, async (req: AuthedRequest, res) => {
  const messages = (req.body?.messages ?? []) as { role: string; content: string }[];
  if (!Array.isArray(messages) || messages.length === 0) {
    return res.status(400).json({ error: "messages_required" });
  }
  const lastUser = [...messages].reverse().find((m) => m.role === "user");
  const safety = shouldBlockThivaMessage(String(lastUser?.content ?? ""));
  if (safety.block) {
    return res.status(400).json({
      error: "thiva_message_blocked",
      reply: "That request is outside Thiva's scope. Please ask about content strategy, analytics, titles, thumbnails, or channel growth.",
      warning: "Repeated misuse can lead to account restrictions.",
    });
  }

  const premium = isPremium(req.user!);
  if (!premium) {
    // 1. Check Device/IP limits (Abuse protection)
    const limitCheck = await checkCreditLimits(req, "chat");
    if (!limitCheck.ok) {
      return res.status(429).json({
        error: limitCheck.error,
        reply: limitCheck.message,
      });
    }

    // 2. Check User Daily limit
    const now = new Date();
    const resetAt = req.user!.thivaFreeDailyResetAt;
    const freshWindow = !resetAt || resetAt.getTime() <= now.getTime();
    const count = freshWindow ? 0 : req.user!.thivaFreeDailyCount;
    if (count >= 3) {
      const nextReset = resetAt && resetAt.getTime() > now.getTime() ? resetAt : new Date(now.getTime() + 24 * 60 * 60 * 1000);
      return res.status(429).json({
        error: "thiva_daily_limit_reached",
        reply: `You have used today's 3 free Thiva messages. Please come back tomorrow or upgrade for more access.`,
        resetAt: nextReset.toISOString(),
      });
    }

    // Consume limits
    await consumeCredit(req, "chat");
    await prisma.user.update({
      where: { id: req.user!.id },
      data: {
        thivaFreeDailyCount: count + 1,
        thivaFreeDailyResetAt: freshWindow ? new Date(now.getTime() + 24 * 60 * 60 * 1000) : resetAt ?? new Date(now.getTime() + 24 * 60 * 60 * 1000),
      },
    });
  }

  if (isSimpleGreeting(messages)) {
    return res.json({
      reply: "Hi, I am here. Ask me about your latest analytics, content ideas, titles, thumbnails, or what to improve next.",
      model: "local_greeting",
    });
  }

  const compactChatSummary = messages
    .slice(-6)
    .map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${String(m.content ?? "").slice(0, 160)}`)
    .join(" | ");

  const fallbackAnalytics =
    "No compact analytics snapshot is available yet. If the user asks about analytics, explain that analytics may still be syncing and suggest opening Analysis or Report once.";

  try {
    if (!env.NVIDIA_API_KEY && !env.NVIDIA_API_KEY_2 && !env.NVIDIA_API_KEY_3 && !env.NVIDIA_API_KEY_4 && !env.NVIDIA_API_KEY_5) {
      return res.status(503).json({ error: "nvidia_not_configured", reply: safeReplyForFailure() });
    }

    const channelScopeId = req.user?.youtubeChannelId ?? "channel";
    const [snapshot, videoSnapshot] = await Promise.all([
      getLatestAnalyticsSnapshot<any>({
        userId: req.user!.id,
        scope: "channel",
        scopeId: channelScopeId,
      }),
      getLatestAnalyticsSnapshot<any>({
        userId: req.user!.id,
        scope: "video",
        scopeId: channelScopeId,
      }),
    ]);

    const reply = await generateChatReply({
      messages: messages.map((m) => ({ role: m.role as any, content: String(m.content ?? "") })),
      analyticsSummaryCompact: compactSnapshotSummary(snapshot, videoSnapshot, fallbackAnalytics),
      chatSummaryCompact: compactChatSummary,
      channelTitle: req.user?.youtubeChannelTitle,
    });

    return res.json({ reply, model: env.NVIDIA_MODEL || "openai/gpt-oss-120b" });
  } catch (err) {
    console.error("[thiva] nvidia chat error:", err);
    return res.status(502).json({ error: "thiva_generation_failed", reply: safeReplyForFailure() });
  }
});
