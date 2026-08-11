import { env } from "../config.js";
import { prisma } from "../db.js";


export type ChatMessage = { role: "user" | "assistant" | "system"; content: string };

const BASE_URL = "https://integrate.api.nvidia.com/v1";
const DEFAULT_MODEL = "openai/gpt-oss-120b";
const BLOCKED_PATTERNS = [
  /\b(write|generate|fix|debug|build|create)\b.*\b(code|script|program|function|class|sql|python|javascript|typescript|html|css|bash|shell)\b/i,
  /\b(cod[eing]?|programming|software)\b.*\b(help|tutorial|example|snippet)\b/i,
];

function getApiKeys() {
  return [env.NVIDIA_API_KEY, env.NVIDIA_API_KEY_2, env.NVIDIA_API_KEY_3, env.NVIDIA_API_KEY_4, env.NVIDIA_API_KEY_5].filter((k): k is string => Boolean(k));
}

export function shouldBlockThivaMessage(text: string) {
  const t = text.trim();
  if (t.length === 0) return { block: true, reason: "empty message" };
  if (BLOCKED_PATTERNS.some((r) => r.test(t))) return { block: true, reason: "code requests are blocked" };
  return { block: false as const };
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

async function nvidiaChatCompletion(args: {
  messages: { role: string; content: string }[];
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
}): Promise<string> {
  const keys = getApiKeys();
  if (keys.length === 0) {
    throw new Error("nvidia_not_configured");
  }

  let lastErr: unknown = null;
  for (const apiKey of keys) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), args.timeoutMs ?? 60_000);
    const res = await fetch(`${BASE_URL}/chat/completions`, {
      method: "POST",
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: env.NVIDIA_MODEL || DEFAULT_MODEL,
        messages: args.messages,
        temperature: args.temperature ?? 0.8,
        top_p: 1,
        max_tokens: args.maxTokens ?? 1024,
        stream: false,
      }),
    }).catch((e) => {
      lastErr = e;
      return null;
    }).finally(() => clearTimeout(timeout));

    if (!res) continue;
    if (res.ok) {
      const data = (await res.json()) as any;
      const content = data?.choices?.[0]?.message?.content;
      if (typeof content === "string") return content;
      lastErr = new Error("nvidia_invalid_response");
      continue;
    }
    const text = await res.text().catch(() => "");
    if (res.status === 429 || res.status === 402 || res.status === 503) {
      lastErr = new Error(`nvidia_http_${res.status}: ${text.slice(0, 500)}`);
      continue;
    }
    throw new Error(`nvidia_http_${res.status}: ${text.slice(0, 500)}`);
  }

  throw lastErr ?? new Error("nvidia_chat_failed");
}

export async function storeAnalyticsSnapshot(args: {
  userId: string;
  scope: "channel" | "video";
  scopeId: string;
  payload: unknown;
  source: string;
}) {
  const payload = JSON.stringify(args.payload);
  const existing = await prisma.analyticsSnapshot.findFirst({
    where: { userId: args.userId, scope: args.scope, scopeId: args.scopeId },
    orderBy: { createdAt: "desc" },
  });
  if (existing) {
    await prisma.analyticsSnapshot.update({
      where: { id: existing.id },
      data: { payload, source: args.source },
    });
    return existing.id;
  }
  const created = await prisma.analyticsSnapshot.create({
    data: { userId: args.userId, scope: args.scope, scopeId: args.scopeId, payload, source: args.source },
  });
  return created.id;
}

export async function getLatestAnalyticsSnapshot<T = unknown>(args: {
  userId: string;
  scope: "channel" | "video";
  scopeId: string;
}): Promise<T | null> {
  const item = await prisma.analyticsSnapshot.findFirst({
    where: { userId: args.userId, scope: args.scope, scopeId: args.scopeId },
    orderBy: { createdAt: "desc" },
  });
  if (!item) return null;
  try {
    return JSON.parse(item.payload) as T;
  } catch {
    return null;
  }
}

function parseJsonObject<T>(content: string): T {
  try {
    return JSON.parse(content) as T;
  } catch {
    const match = content.match(/\{[\s\S]*\}/);
    if (!match) throw new Error("nvidia_json_missing");
    return JSON.parse(match[0]) as T;
  }
}

function asText(value: unknown): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.map((v) => asText(v)).filter(Boolean).join(" ");
  if (value == null) return "";
  return String(value);
}

export async function generateChatReply(args: {
  messages: ChatMessage[];
  analyticsSummaryCompact: string;
  chatSummaryCompact?: string;
  channelTitle?: string | null;
}): Promise<string> {
  const { messages } = args;
  const trimmed = messages
    .slice(-8)
    .map((m) => ({ role: m.role, content: m.content }))
    .filter((m) => m.content.trim().length > 0);

  const system = {
    role: "system",
    content: [
      "You are Thiva, the user's private AI assistant inside CreDB. Solo Entrepreneur, Bishesh Mishra has founded the Credb platform ",
      "Be natural, calm, and personal, like a premium chat assistant. For greetings or small talk, reply briefly and warmly. Do not launch into a strategy plan unless the user asks for strategy.",
      "When the user asks about YouTube performance, use the compact analytics context. Never invent metrics. If data is missing, say what you can see and what needs to be measured.",
      "Keep answers practical and conversational. Avoid markdown tables unless the user explicitly asks for a table. Prefer short paragraphs and small bullet lists only when they help.",
      "Privacy: never ask for API keys, tokens, passwords, or secrets. You only receive compact analytics summaries, not raw private data.",
      args.channelTitle ? `Channel: ${args.channelTitle}` : "",
      `Compact analytics context:\n${args.analyticsSummaryCompact}`,
      args.chatSummaryCompact ? `Recent conversation summary:\n${args.chatSummaryCompact}` : "",
    ]
      .filter(Boolean)
      .join("\n\n"),
  };

  const payloadMessages = [system, ...trimmed];

  const maxRetries = 0;
  let lastErr: unknown = null;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await nvidiaChatCompletion({ messages: payloadMessages, temperature: 0.55, maxTokens: 650, timeoutMs: 45_000 });
    } catch (e) {
      lastErr = e;
      if (attempt < maxRetries) await sleep(350 * (attempt + 1));
    }
  }
  throw lastErr ?? new Error("nvidia_chat_failed");
}

export async function generateReport(args: {
  analyticsSummaryCompact: string;
  videoTitle: string;
  isShort: boolean;
}): Promise<{
  executiveSummary: string;
  subscriberAnalysis: string;
  videoPerformance: string;
  engagementAnalysis: string;
  strengths: string[];
  weaknesses: string[];
  growthOpportunities: string[];
  contentRecommendations: string[];
  plan7Day: string[];
  plan30Day: string[];
}> {
  const { analyticsSummaryCompact, videoTitle, isShort } = args;

  const prompt = [
    "You are Thiva (premium): content strategist + analytics expert + creator manager + growth advisor.",
    "Use ONLY the compact analytics summary provided. Do not invent precise numbers.",
    "Produce a report in a single JSON object with the exact keys listed. Keep each string concise (no markdown tables).",
    `Video: ${videoTitle}`,
    `Format: ${isShort ? "Short (Vertical)" : "Long-form"}`,
    "Analytics summary (trusted, compact):\n" + analyticsSummaryCompact,
    "For the contentRecommendations key, you must provide highly specific and actionable advice including:",
    "- A detailed analysis of the video's 'Hook' and 'Hooked Time' (e.g., performance in first 30 seconds vs drop-off timestamps).",
    "- Direct improvements to increase audience retention based on the average view duration.",
    "- Suggestions to optimize title, pacing, and visual hooks to sustain subscriber interest.",
    "JSON keys: executiveSummary, subscriberAnalysis, videoPerformance, engagementAnalysis, strengths, weaknesses, growthOpportunities, contentRecommendations, plan7Day, plan30Day",
    "Each of strengths/weaknesses/growthOpportunities/contentRecommendations/plan7Day/plan30Day must be an array of strings.",
    "Return only valid JSON.",
  ].join("\n");

  const system = {
    role: "system",
    content:
      "You output strict JSON only. No markdown. No extra keys. If you cannot comply, return JSON with empty arrays and an error field inside executiveSummary.",
  };

  const user = { role: "user", content: prompt };

  const maxRetries = 2;
  let lastErr: unknown = null;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const content = await nvidiaChatCompletion({
        messages: [system, user],
        temperature: 0.6,
        maxTokens: 1400,
      });
      const parsed = parseJsonObject<any>(content);
      return parsed;
    } catch (e) {
      lastErr = e;
      if (attempt < maxRetries) await sleep(350 * (attempt + 1));
    }
  }
  throw lastErr ?? new Error("nvidia_report_failed");
}

export async function generateChannelReport(args: {
  analyticsSummaryCompact: string;
  videoSummaryCompact: string;
  channelTitle?: string | null;
}): Promise<{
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
}> {
  const prompt = [
    "You are Thiva, a senior YouTube strategist writing a premium channel performance report.",
    "Use only the compact analytics and video summaries provided. Never invent exact metrics.",
    "Explain what changed, what it likely means, and what the creator should do next.",
    "Separate recent video performance from slightly older video performance when the provided video list supports it.",
    "Tone: professional, direct, specific, and readable for a solo creator. No generic motivational filler.",
    "Return strict JSON with keys: executiveSummary, recentPerformance, olderPerformance, analyticsExplanation, strengths, weaknesses, growthOpportunities, contentRecommendations, plan7Day, plan30Day.",
    "Each list key must be an array of strings.",
    args.channelTitle ? `Channel: ${args.channelTitle}` : "",
    `Channel analytics summary:\n${args.analyticsSummaryCompact}`,
    `Video performance summary:\n${args.videoSummaryCompact}`,
    "Return only valid JSON.",
  ]
    .filter(Boolean)
    .join("\n\n");

  const system = {
    role: "system",
    content:
      "You output strict JSON only. No markdown. No extra keys. If you cannot comply, return JSON with empty arrays and an error field inside executiveSummary.",
  };

  const user = { role: "user", content: prompt };
  const content = await nvidiaChatCompletion({
    messages: [system, user],
    temperature: 0.6,
    maxTokens: 1600,
  });
  return parseJsonObject(content);
}

export async function getCachedReportOrNull(args: { userId: string; videoId: string; reportType: string; maxAgeMs: number }) {
  try {
    const item = await prisma.thivaReportCache.findFirst({
      where: { userId: args.userId, videoId: args.videoId, reportType: args.reportType },
      orderBy: { createdAt: "desc" },
    });
    if (!item) return null;
    const ageMs = Date.now() - item.createdAt.getTime();
    if (ageMs >= args.maxAgeMs) return null;
    return item;
  } catch (err) {
    // If Prisma Client/model isn't ready yet or DB table doesn't exist, gracefully disable caching.
    console.warn("[nvidiaThiva] getCachedReportOrNull disabled (cache unavailable)", err);
    return null;
  }
}


export async function upsertReportCache(args: {
  userId: string;
  videoId: string;
  reportType: string;
  payload: any;
  source: string;
}) {
  const summaryText = asText(args.payload.executiveSummary);
  const growthText = Array.isArray(args.payload.growthOpportunities)
    ? args.payload.growthOpportunities.map((v: unknown) => asText(v)).join("\n")
    : asText(args.payload.growthOpportunities);
  const existing = await prisma.thivaReportCache.findFirst({
    where: { userId: args.userId, videoId: args.videoId, reportType: args.reportType },
    orderBy: { createdAt: "desc" },
  });

  const improvements = Array.isArray(args.payload?.contentRecommendations)
    ? JSON.stringify(args.payload.contentRecommendations)
    : JSON.stringify([]);

  if (existing) {
    await prisma.thivaReportCache.update({
      where: { id: existing.id },
      data: {
        summary: summaryText,
        growth: growthText,
        improvements,
        source: args.source,
        refreshLockedAt: null,
      },
    });
    return existing.id;
  }

  const created = await prisma.thivaReportCache.create({
    data: {
      userId: args.userId,
      videoId: args.videoId,
      reportType: args.reportType,
      summary: summaryText,
      growth: growthText,
      improvements,
      source: args.source,
      refreshLockedAt: null,
    },
  });
  return created.id;
}

export async function tryLockReportRefresh(args: { userId: string; videoId: string; reportType: string; lockMs: number }) {
  // Prevent duplicate refresh: if locked recently, do nothing.
  const item = await prisma.thivaReportCache.findFirst({
    where: { userId: args.userId, videoId: args.videoId, reportType: args.reportType },
    orderBy: { createdAt: "desc" },
  });

  const now = new Date();
  if (!item) return false;
  if (item.refreshLockedAt) {
    const age = now.getTime() - item.refreshLockedAt.getTime();
    if (age < args.lockMs) return false;
  }

  await prisma.thivaReportCache.update({
    where: { id: item.id },
    data: { refreshLockedAt: now },
  });
  return true;
}
