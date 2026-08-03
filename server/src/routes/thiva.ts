import { Router } from "express";
import { env } from "../config.js";
import { requireAuth, isPremium, type AuthedRequest } from "../middleware/auth.js";
import { generateChatReply, getLatestAnalyticsSnapshot, shouldBlockThivaMessage } from "../services/nvidiaThiva.js";

export const thivaRouter = Router();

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

thivaRouter.post("/chat", requireAuth, async (req: AuthedRequest, res) => {
  if (!isPremium(req.user!)) {
    return res.status(402).json({ error: "premium_required", assistant: "Thiva" });
  }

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
    if (!env.NVIDIA_API_KEY) {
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
