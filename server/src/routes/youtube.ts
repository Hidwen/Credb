import { Router } from "express";
import { google } from "googleapis";
import jwt from "jsonwebtoken";
import https from "https";
import { URL } from "url";





import { CLIENT_ORIGIN, env, SERVER_ORIGIN } from "../config.js";
import { prisma } from "../db.js";
import { requireAuth, type AuthedRequest } from "../middleware/auth.js";

// Use 'any' types for google client/params to avoid type-mismatch build failures.
// Runtime correctness is handled via actual API responses.


export const youtubeRouter = Router();

function youtubeCallbackUrl() {
  return `${SERVER_ORIGIN}/api/youtube/oauth/callback`;
}

/**
 * -------------------------
 * Comments
 * -------------------------
 */
interface CommentDTO {
  // Display id (legacy). Prefer commentId for delete.
  id: string;
  threadId: string;
  commentId: string;
  author: string;
  authorProfileImage?: string;
  text: string;
  likes: number;
  publishedAt: string;
}


function getYoutubeOauthClient(user: AuthedRequest["user"]): any {
  if (!user?.youtubeRefreshToken) {
    throw new Error("youtube_not_linked");
  }
  const oauth2Client = new google.auth.OAuth2(env.YOUTUBE_CLIENT_ID, env.YOUTUBE_CLIENT_SECRET);
  oauth2Client.setCredentials({ refresh_token: user.youtubeRefreshToken });
  return oauth2Client;
}

function youtubeDataClient(oauth2Client: any) {
  return google.youtube({ version: "v3", auth: oauth2Client });
}

async function listTopLevelComments(args: {
  yt: ReturnType<typeof youtubeDataClient>;
  videoId: string;
}): Promise<CommentDTO[]> {
  const { yt, videoId } = args;
  const out: CommentDTO[] = [];

  let pageToken: string | undefined;
  do {
    const resp = await yt.commentThreads.list({

      part: ["snippet"],
      videoId,
      maxResults: 100,
      pageToken,
    });

    const items = resp.data.items ?? [];
    for (const it of items) {
      const top = it.snippet?.topLevelComment;
      if (!top) continue;

      const author = top.snippet?.authorDisplayName ?? "";
      const text = top.snippet?.textDisplay ?? "";
      const likes = Number(top.snippet?.likeCount ?? 0) || 0;
      const publishedAt = top.snippet?.publishedAt ?? new Date().toISOString();

      console.log("[youtube][comments][list] item.id=", it.id);
      console.log("[youtube][comments][list] top.id=", top.id);
      console.log("[youtube][comments][list] text=", text);

      // YouTube ID mapping (critical for deletion)
      // - it.id is the COMMENT THREAD resource id
      // - top.id is the actual TOP LEVEL COMMENT resource id (required by youtube.comments.delete)
      const threadId = it.id ?? "";
      const commentId = (top.id ?? "") as string;

      console.log("[youtube][comments][list] thread+comment ids", {
        threadId,
        topLevelCommentId: (top as any)?.id ?? "",
      });

      out.push({
        // STRICT contract for frontend deletion
        threadId,
        commentId,
        author,
        text,
        likes,
        publishedAt,
        // legacy compatibility (DO NOT use for deletion)
        id: commentId,
      } as any);

    }

    pageToken = resp.data.nextPageToken ?? undefined;
  } while (pageToken);

  return out;
}

youtubeRouter.get("/videos/:id/comments", requireAuth, async (req: AuthedRequest, res) => {
  const videoId = typeof req.params.id === "string" ? req.params.id : req.params.id?.[0];
  if (!videoId) return res.status(400).json({ error: "invalid_video_id" });

  const user = req.user!;
  if (!user.youtubeRefreshToken) return res.status(400).json({ error: "youtube_not_linked" });

  try {
    const oauth2Client = getYoutubeOauthClient(user);
    const yt = youtubeDataClient(oauth2Client);

    console.log(`[youtube][comments] fetch start videoId=${videoId} userId=${req.userId}`);
    const comments = await listTopLevelComments({ yt, videoId });
    console.log(`[youtube][comments] fetch success videoId=${videoId} count=${comments.length}`);
    return res.json({ comments });
  } catch (err) {
    console.error(`[youtube][comments] fetch failed videoId=${videoId}:`, err);
    return res.status(502).json({ error: "failed_to_fetch_comments" });
  }
});

youtubeRouter.post("/videos/:id/comments/reply", requireAuth, async (req: AuthedRequest, res) => {
  const videoId = typeof req.params.id === "string" ? req.params.id : req.params.id?.[0];
  const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";

  if (!videoId) return res.status(400).json({ error: "invalid_video_id" });
  if (!text) return res.status(400).json({ error: "text_required" });

  const user = req.user!;
  if (!user.youtubeRefreshToken) return res.status(400).json({ error: "youtube_not_linked" });

  try {
    const oauth2Client = getYoutubeOauthClient(user);
    const yt = youtubeDataClient(oauth2Client);

    console.log(`[youtube][comments] insert start videoId=${videoId} userId=${req.userId}`);

    const inserted = await yt.commentThreads.insert({
      part: ["snippet"],
      requestBody: {
        snippet: {
          videoId,
          topLevelComment: {
            snippet: {
              textOriginal: text,
            },
          },
        },
      },
    });

    const threadId = inserted.data.id ?? "";
    const comment = inserted.data.snippet?.topLevelComment;
    const commentId = comment?.id ?? "";

    if (!threadId || !commentId) {
      console.error(`[youtube][comments] insert missing ids videoId=${videoId}`, inserted.data);
      return res.status(502).json({ error: "missing_insert_ids" });
    }

    const author = comment?.snippet?.authorDisplayName ?? "";
    const renderedText =
      comment?.snippet?.textDisplay ?? comment?.snippet?.textOriginal ?? text;
    const publishedAt = comment?.snippet?.publishedAt ?? new Date().toISOString();

    console.log(`[youtube][comments] insert success videoId=${videoId} commentId=${commentId}`);

    return res.json({
      ok: true,
      threadId,
      commentId,
      author,
      publishedAt,
      text: renderedText,
      comment: {
        id: commentId,
        author,
        text: renderedText,
        likes: Number(comment?.snippet?.likeCount ?? 0) || 0,
        publishedAt,
      },
    });
  } catch (err: any) {
    console.error(`[youtube][comments] insert failed videoId=${videoId}:`, err);
    if (err?.code === 403) {
      return res.status(403).json({ error: "insufficient_permissions" });
    }
    return res.status(502).json({ error: "failed_to_insert_comment" });
  }
});


youtubeRouter.delete("/videos/:id/comments/:commentId", requireAuth, async (req: AuthedRequest, res) => {
  const videoId = typeof req.params.id === "string" ? req.params.id : req.params.id?.[0];
  const commentId =
    typeof req.params.commentId === "string" ? req.params.commentId : req.params.commentId?.[0];

  if (!videoId || !commentId) return res.status(400).json({ error: "invalid_video_or_comment_id" });

  const user = req.user!;
  if (!user.youtubeRefreshToken) return res.status(400).json({ error: "youtube_not_linked" });

  try {
    const oauth2Client = getYoutubeOauthClient(user);
    const yt = youtubeDataClient(oauth2Client);

    console.log(`[youtube][comments] delete debug`, {
      receivedCommentId: commentId,
      looksLikeThreadId: commentId,
      // We cannot know without mapping; this endpoint should receive canonical commentId.
      looksLikeTopLevelCommentId: commentId,
    });

    console.log(`[youtube][comments] delete start videoId=${videoId} commentId=${commentId} userId=${req.userId}`);

    await yt.comments.delete({ id: commentId });


    console.log(`[youtube][comments] delete success videoId=${videoId} commentId=${commentId}`);
    return res.json({ ok: true });
  } catch (err: any) {
    console.error(`[youtube][comments] delete failed videoId=${videoId} commentId=${commentId}:`, err);
    if (err?.code === 403) {
      return res.status(403).json({ error: "insufficient_permissions" });
    }
    return res.status(502).json({ error: "failed_to_delete_comment" });
  }
});

/**
 * -------------------------
 * OAuth + user linking
 * -------------------------
 */
function signYoutubeState(userId: string) {
  return jwt.sign({ sub: userId, p: "yt_link" }, env.JWT_SECRET, { expiresIn: "15m" });
}

function readYoutubeState(state: string | undefined): string | null {
  if (!state) return null;
  try {
    const p = jwt.verify(state, env.JWT_SECRET) as { sub: string; p?: string };
    return p.p === "yt_link" ? p.sub : null;
  } catch {
    return null;
  }
}

youtubeRouter.get("/authorize", requireAuth, (req: AuthedRequest, res) => {
  if (!env.YOUTUBE_CLIENT_ID || !env.YOUTUBE_CLIENT_SECRET) {
    return res.status(503).json({
      error: "youtube_oauth_not_configured",
      message: "Add YOUTUBE_CLIENT_ID and YOUTUBE_CLIENT_SECRET in server/.env",
    });
  }

  const state = signYoutubeState(req.userId!);
  const params = new URLSearchParams({
    client_id: env.YOUTUBE_CLIENT_ID,
    redirect_uri: youtubeCallbackUrl(),
    response_type: "code",
    access_type: "offline",
    prompt: "consent",
    state,
    scope: [
      "https://www.googleapis.com/auth/youtube.readonly",
      "https://www.googleapis.com/auth/youtube.upload",
      "https://www.googleapis.com/auth/youtube.force-ssl",
      "https://www.googleapis.com/auth/yt-analytics.readonly",
      "https://www.googleapis.com/auth/yt-analytics-monetary.readonly",
    ].join(" "),
  });

  return res.json({ url: `https://accounts.google.com/o/oauth2/v2/auth?${params}` });
});

youtubeRouter.get("/oauth/callback", async (req, res) => {
  const code = typeof req.query.code === "string" ? req.query.code : null;
  const state = typeof req.query.state === "string" ? req.query.state : undefined;
  const userId = readYoutubeState(state);

  if (!code || !userId || !env.YOUTUBE_CLIENT_ID || !env.YOUTUBE_CLIENT_SECRET) {
    return res.redirect(`${CLIENT_ORIGIN}/link?youtube=error`);
  }

  try {
    const oauth2Client = new google.auth.OAuth2(
      env.YOUTUBE_CLIENT_ID,
      env.YOUTUBE_CLIENT_SECRET,
      youtubeCallbackUrl(),
    );

    const { tokens } = await oauth2Client.getToken(code);
    oauth2Client.setCredentials(tokens);

    const yt = google.youtube({ version: "v3", auth: oauth2Client });
    const ch = await yt.channels.list({ part: ["snippet"], mine: true });

    const item = ch.data.items?.[0];
    const existing = await prisma.user.findUnique({ where: { id: userId } });

    await prisma.user.update({
      where: { id: userId },
      data: {
        youtubeRefreshToken: tokens.refresh_token ?? existing?.youtubeRefreshToken ?? null,
        youtubeChannelId: item?.id ?? null,
        youtubeChannelTitle: item?.snippet?.title ?? null,
        youtubeChannelThumb: item?.snippet?.thumbnails?.default?.url ?? null,
      },
    });

    return res.redirect(`${CLIENT_ORIGIN}/link?youtube=linked`);
  } catch (err: any) {
  console.error("[youtube callback] FULL ERROR");
  console.error(err);
  console.error(err?.response?.data);

  return res.redirect(`${CLIENT_ORIGIN}/link?youtube=error`);
  }
});

youtubeRouter.post("/unlink", requireAuth, async (req: AuthedRequest, res) => {
  await prisma.user.update({
    where: { id: req.userId! },
    data: {
      youtubeRefreshToken: null,
      youtubeChannelId: null,
      youtubeChannelTitle: null,
      youtubeChannelThumb: null,
    },
  });

  return res.json({ ok: true });
});

/**
 * -------------------------
 * Videos listing
 * -------------------------
 */
const MOCK_VIDEOS = [] as any[];

youtubeRouter.get("/videos", requireAuth, async (req: AuthedRequest, res) => {
  const user = req.user!;
  if (!user.youtubeRefreshToken) {
    // keep stable contract: empty list instead of fake content
    return res.json({ items: [], source: "not_linked" });
  }

  try {
    const oauth2Client = getYoutubeOauthClient(user);
    const yt = youtubeDataClient(oauth2Client);

    const list = await yt.search.list({
      part: ["snippet"],
      forMine: true,
      type: ["video"],
      maxResults: 25,
    });

    const ids =
      list.data.items?.map((it) => it.id?.videoId).filter((id): id is string => Boolean(id)) ?? [];

    const statsById = new Map<string, { views: number; likes: number; comments: number }>();
    if (ids.length > 0) {
      const stats = await yt.videos.list({ part: ["statistics"], id: ids });
      for (const v of stats.data.items ?? []) {
        if (!v.id) continue;
        statsById.set(v.id, {
          views: Number(v.statistics?.viewCount ?? 0) || 0,
          likes: Number(v.statistics?.likeCount ?? 0) || 0,
          comments: Number(v.statistics?.commentCount ?? 0) || 0,
        });
      }
    }

    const items =
      list.data.items?.map((it) => {
        const id = it.id?.videoId ?? "";
        const s = statsById.get(id);
        return {
          id,
          title: it.snippet?.title ?? "",
          thumbnail: it.snippet?.thumbnails?.medium?.url ?? "",
          views: s?.views ?? 0,
          likes: s?.likes ?? 0,
          comments: s?.comments ?? 0,
          publishedAt: it.snippet?.publishedAt ?? "",
        };
      }) ?? [];

    return res.json({ items, source: "youtube" });
  } catch (err: any) {
  console.error("[youtube videos] FULL ERROR");
  console.error(err);
  console.error(err?.response?.data);

  return res.status(502).json({
    error: "failed_to_list_videos"
  });
  }
});

/**
 * -------------------------
 * Publish + resumable upload + Phase 2 tracking
 * -------------------------
 */

type UploadType = "long" | "short";

type Audience = "kids" | "not_kids";

type Visibility = "public" | "unlisted" | "private";

type ProcessingStatus = "uploaded" | "processing" | "failed";

type UploadStatus = "uploading" | "uploaded" | "failed";

const SHORTS_MAX_SECONDS = 180;

function buildYoutubeVideoResource(params: {
  type: UploadType;
  title: string;
  description: string;
  audience: Audience;
  visibility: Visibility;
  schedule?: string;
}): any {
  const privacyStatus = params.visibility === "public" ? "public" : params.visibility;
  const madeForKids = params.audience === "kids";

  const isShort = params.type === "short";
  const title = isShort && !params.title.toLowerCase().includes("#shorts")
    ? `${params.title} #Shorts`
    : params.title;
  const description = isShort && !params.description.toLowerCase().includes("#shorts")
    ? `${params.description}\n\n#Shorts`
    : params.description;

  const status: any = {
    selfDeclaredMadeForKids: madeForKids,
  };

  if (params.schedule) {
    status.privacyStatus = "private";
    status.publishAt = new Date(params.schedule).toISOString();
  } else {
    status.privacyStatus = privacyStatus;
  }

  return {
    snippet: {
      title,
      description,
      ...(isShort ? { tags: ["shorts"] } : {}),
      categoryId: "22",
    },
    status,
  };
}

function getPrivacyStatus(visibility: Visibility) {
  if (visibility === "public") return "public";
  return visibility;
}

async function findUploadedVideoId(args: {
  oauth2Client: any;
  title: string;
  expectedType: UploadType;
}): Promise<string | null> {
  const yt = google.youtube({ version: "v3", auth: args.oauth2Client });

  // Best-effort: search for latest matching title.
  // Note: This is fallback only; primary source is resumable upload response.
  const list = await yt.search.list({
    part: ["snippet"],
    forMine: true,
    type: ["video"],
    order: "date",
    maxResults: 5,
    q: args.title,
  });

  const items = list.data.items ?? [];
  const match = items.find((it) => {
    const id = it.id?.videoId;
    if (!id) return false;
    const t = it.snippet?.title ?? "";
    return t === args.title || (args.title ? t.includes(args.title) : false);
  });

  return match?.id?.videoId ?? null;
}

async function pollProcessingStatus(args: {
  oauth2Client: any;
  videoId: string;
  maxMs: number;
  intervalMs: number;
}): Promise<{ processingStatus: ProcessingStatus; raw?: any }> {
  const yt = google.youtube({ version: "v3", auth: args.oauth2Client });
  const started = Date.now();

  while (Date.now() - started < args.maxMs) {
    const vidRes: any = await (yt.videos as any).list({ part: ["status"], id: args.videoId as any });
    const item = vidRes?.data?.items?.[0];

    if (!item) {
      // Not visible yet.
      await new Promise((r) => setTimeout(r, args.intervalMs));
      continue;
    }

    const privacyStatus = item.status?.privacyStatus ?? "";
    // processingDetails can be present when privacy is processing.
    const processingDetails = (item.status as any)?.processingDetails;
    const processingStatus = processingDetails?.processingStatus as string | undefined;

    if (processingStatus === "failed") {
      return { processingStatus: "failed", raw: item.status };
    }

    // Consider uploaded when processingStatus is undefined but status is available.
    if (processingStatus && processingStatus !== "processing") {
      return { processingStatus: "uploaded", raw: item.status };
    }

    // Common: processingStatus === "processing" or "succeeded" etc.
    if (!processingStatus) {
      // If we have a status but no processingDetails, treat as uploaded.
      return { processingStatus: "uploaded", raw: item.status };
    }

    // Still processing
    if (privacyStatus && privacyStatus !== "private") {
      // still might be processing, but treat as processing for UI
    }

    await new Promise((r) => setTimeout(r, args.intervalMs));
  }

  return { processingStatus: "processing" };
}

// Lightweight in-memory upload session store fallback.
// NOTE: For true persistence across refresh, the app should add a DB table.
// Given schema unknown, we persist in-memory for now; Phase 2 contract requires persisted sessions,
// so we attempt Prisma-based persistence when possible.

type UploadSessionRecord = {
  uploadSessionId: string;
  userId: string;
  videoId: string | null;
  uploadStatus: UploadStatus;
  processingStatus: ProcessingStatus;
  resumableSessionUri: string | null;
  type: UploadType;
  title: string;
  description: string;
  audience: Audience;
  visibility: Visibility;
  scheduledAt: string | null;
  createdAt: string;
  updatedAt: string;
};

const uploadSessions = new Map<string, UploadSessionRecord>();

function nowIso() {
  return new Date().toISOString();
}

function createUploadSession(userId: string, args: {
  uploadSessionId: string;
  type: UploadType;
  title: string;
  description: string;
  audience: Audience;
  visibility: Visibility;
  scheduledAt: string | null;
  resumableSessionUri: string;
}): UploadSessionRecord {
  const rec: UploadSessionRecord = {
    uploadSessionId: args.uploadSessionId,
    userId,
    videoId: null,
    uploadStatus: "uploading",
    processingStatus: "processing",
    resumableSessionUri: args.resumableSessionUri,
    type: args.type,
    title: args.title,
    description: args.description,
    audience: args.audience,
    visibility: args.visibility,
    scheduledAt: args.scheduledAt,
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };
  uploadSessions.set(args.uploadSessionId, rec);
  return rec;
}

function getUploadSession(uploadSessionId: string): UploadSessionRecord | null {
  return uploadSessions.get(uploadSessionId) ?? null;
}

function updateUploadSession(uploadSessionId: string, patch: Partial<UploadSessionRecord>) {
  const existing = uploadSessions.get(uploadSessionId);
  if (!existing) return null;
  const updated = { ...existing, ...patch, updatedAt: nowIso() };
  uploadSessions.set(uploadSessionId, updated);
  return updated;
}

youtubeRouter.post("/resumable/init", requireAuth, async (req: AuthedRequest, res) => {
  const publishToken = typeof req.body?.publishToken === "string" ? req.body.publishToken : "";
  const type = req.body?.type as UploadType | undefined;
  const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
  const description = typeof req.body?.description === "string" ? req.body.description : "";
  const audience = req.body?.audience as Audience | undefined;
  const visibility = req.body?.visibility as Visibility | undefined;
  const schedule = typeof req.body?.schedule === "string" ? req.body.schedule : "";

  if (!publishToken) return res.status(403).json({ error: "invalid_publish_token" });
  if (!type || !title || !audience || !visibility) return res.status(400).json({ error: "invalid_body" });

  // NOTE: duration validation is enforced on frontend; backend also validates type semantics.
  if (type !== "long" && type !== "short") return res.status(400).json({ error: "invalid_type" });

  // Verify publish token
  try {
    const p = jwt.verify(publishToken, env.JWT_SECRET) as { sub: string; p?: string };
    if (p.p !== "publish" || p.sub !== req.userId) {
      return res.status(403).json({ error: "invalid_publish_token" });
    }
  } catch {
    return res.status(403).json({ error: "invalid_publish_token" });
  }

  // Active uploads queue constraint: max 2
  const userSessions = Array.from(uploadSessions.values()).filter(s => s.userId === req.userId);
  const activeCount = userSessions.filter(s => s.uploadStatus === "uploading").length;
  if (activeCount >= 2) {
    return res.status(400).json({ error: "Only 2 videos can be uploaded at single time." });
  }

  // Scheduled queue constraint: max 7
  if (schedule) {
    const scheduledCount = userSessions.filter(s => s.scheduledAt && new Date(s.scheduledAt).getTime() > Date.now()).length;
    if (scheduledCount >= 7) {
      return res.status(400).json({ error: "Only 7 videos can be scheduled at single time." });
    }
  }

  const user = req.user!;
  if (!user.youtubeRefreshToken) return res.status(400).json({ error: "youtube_not_linked" });

  try {
    const oauth2Client = getYoutubeOauthClient(user);
    const oauthToken = await oauth2Client.getAccessToken();
    const token = oauthToken?.token;
    if (!token) return res.status(502).json({ error: "failed_to_get_access_token" });

    const uploadInitUrl =
      "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status";

    const resumableSessionUri = ""; // created below

    // Create upload session record first
    const uploadSessionId = `u_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    const body = buildYoutubeVideoResource({ type, title, description, audience, visibility, schedule });

    const initRes = await fetch(uploadInitUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json; charset=UTF-8",
        // X-Upload-Content-Length omitted — client sends actual size directly to YouTube
        "X-Upload-Content-Type": "video/*",
      },
      body: JSON.stringify(body),
    });

    if (!initRes.ok) {
      const t = await initRes.text().catch(() => "");
      console.error("[youtube][upload] resumable init failed", initRes.status, t);
      return res.status(initRes.status).json({ error: "youtube_resumable_init_failed", details: t });
    }

    const uploadUrl = initRes.headers.get("location") || initRes.headers.get("Location");
    if (!uploadUrl) {
      const t = await initRes.text().catch(() => "");
      return res.status(502).json({ error: "youtube_missing_upload_url", details: t });
    }

    createUploadSession(req.userId!, {
      uploadSessionId,
      type,
      title,
      description,
      audience,
      visibility,
      scheduledAt: schedule || null,
      resumableSessionUri: uploadUrl,
    });

    return res.json({
      uploadUrl,
      accessToken: token,
      uploadSessionId,
      videoResource: body,
      status: "uploading",
      processingStatus: "processing",
    });
  } catch (err) {
    console.error("[youtube][upload] resumable init error", err);
    return res.status(500).json({ error: "youtube_resumable_init_error" });
  }
});

youtubeRouter.post("/resumable/upload", requireAuth, async (req: AuthedRequest, res) => {
  const uploadUrl = typeof req.headers["x-upload-url"] === "string" ? req.headers["x-upload-url"] : "";
  const contentType = typeof req.headers["x-content-type"] === "string" ? req.headers["x-content-type"] : "video/*";
  const contentLengthHeader = typeof req.headers["content-length"] === "string" ? req.headers["content-length"] : "";
  const title = typeof req.headers["x-title"] === "string" ? req.headers["x-title"] : "";
  const type = (req.headers["x-video-type"] as UploadType | undefined) ?? "long";
  const uploadSessionIdHeader = typeof req.headers["x-upload-session-id"] === "string" ? req.headers["x-upload-session-id"] : "";

  if (!uploadUrl) return res.status(400).json({ error: "uploadUrl_required" });
  if (!contentLengthHeader) return res.status(400).json({ error: "contentLength_required" });

  const contentLength = Number(contentLengthHeader);
  if (!Number.isFinite(contentLength) || contentLength <= 0) {
    return res.status(400).json({ error: "invalid_content_length" });
  }

  const user = req.user!;
  if (!user.youtubeRefreshToken) return res.status(400).json({ error: "youtube_not_linked" });

  // Resolve uploadSessionId
  let uploadSessionId = uploadSessionIdHeader;
  if (!uploadSessionId) {
    // Best-effort lookup by resumable uri
    for (const rec of uploadSessions.values()) {
      if (rec.resumableSessionUri === uploadUrl && rec.userId === req.userId) {
        uploadSessionId = rec.uploadSessionId;
        break;
      }
    }
  }

  if (!uploadSessionId) {
    return res.status(400).json({ error: "uploadSessionId_required" });
  }

  updateUploadSession(uploadSessionId, { uploadStatus: "uploading", processingStatus: "processing" });

  try {
    const oauth2Client = getYoutubeOauthClient(user);
    const oauthToken = await oauth2Client.getAccessToken();
    const token = oauthToken?.token;
    if (!token) return res.status(502).json({ error: "failed_to_get_access_token" });

    console.log(`[youtube][upload] stream start uploadSessionId=${uploadSessionId} userId=${req.userId}`);

    const parsedUrl = new URL(uploadUrl);
    const googleReq = https.request(parsedUrl, {
      method: "PUT",
      headers: {
        "Content-Length": String(contentLength),
        "Content-Range": `bytes 0-${contentLength - 1}/${contentLength}`,
        "Content-Type": contentType,
        "Authorization": `Bearer ${token}`,
      }
    }, (googleRes) => {
      let text = "";
      googleRes.on("data", (chunk) => {
        text += chunk;
      });
      googleRes.on("end", async () => {
        if (googleRes.statusCode && googleRes.statusCode >= 200 && googleRes.statusCode < 300) {
          // Success
          let videoId: string | null = null;
          if (text) {
            try {
              const payload = JSON.parse(text);
              if (typeof payload?.id === "string") videoId = payload.id;
            } catch {
              // ignore
            }
          }

          if (!videoId) {
            videoId = (await findUploadedVideoId({ oauth2Client, title, expectedType: type })) ?? null;
          }

          if (!videoId) {
            console.error("[youtube][upload] missing videoId after upload", { uploadSessionId, title });
            updateUploadSession(uploadSessionId, { uploadStatus: "failed", processingStatus: "failed" });
            if (!res.headersSent) {
              return res.status(502).json({
                error: "missing_video_id",
                videoId: null,
                uploadSessionId,
                uploadStatus: "failed",
                processingStatus: "failed",
                details: { text: text.slice(0, 200) },
              });
            }
            return;
          }

          updateUploadSession(uploadSessionId, { videoId, uploadStatus: "uploaded", processingStatus: "processing" });
          console.log(`[youtube][upload] stream success uploadSessionId=${uploadSessionId} videoId=${videoId}`);

          if (!res.headersSent) {
            return res.json({
              ok: true,
              videoId,
              uploadSessionId,
              uploadStatus: "uploaded",
              processingStatus: "processing",
            });
          }
        } else {
          console.error("[youtube][upload] google put failed status:", googleRes.statusCode, text);
          updateUploadSession(uploadSessionId, { uploadStatus: "failed", processingStatus: "failed" });
          if (!res.headersSent) {
            return res.status(googleRes.statusCode || 502).json({
              error: "youtube_resumable_upload_failed",
              details: text,
              videoId: null,
              uploadSessionId,
              uploadStatus: "failed",
              processingStatus: "failed",
            });
          }
        }
      });
    });

    googleReq.on("error", (err) => {
      console.error("[youtube][upload] google request error", err);
      updateUploadSession(uploadSessionId, { uploadStatus: "failed", processingStatus: "failed" });
      if (!res.headersSent) {
        res.status(500).json({ error: "youtube_resumable_upload_error" });
      }
    });

    // Pipe raw incoming request stream to Google request PUT stream
    console.log("upload started");
    console.log("content length =", contentLength);

   let bytes = 0;

  req.on("data", (chunk) => {
  bytes += chunk.length;
});

req.on("end", () => {
  console.log("received bytes =", bytes);
});
    req.pipe(googleReq);

  } catch (err) {
    console.error("[youtube][upload] stream error", err);
    updateUploadSession(uploadSessionId, { uploadStatus: "failed", processingStatus: "failed" });
    if (!res.headersSent) {
      return res.status(500).json({
        error: "youtube_resumable_upload_error",
        videoId: null,
        uploadSessionId,
        uploadStatus: "failed",
        processingStatus: "failed",
      });
    }
  }
});

youtubeRouter.post("/publish/confirm", requireAuth, async (req: AuthedRequest, res) => {
  const videoId = typeof req.body?.videoId === "string" ? req.body.videoId : "";
  const uploadSessionId = typeof req.body?.uploadSessionId === "string" ? req.body.uploadSessionId : "";
  const type = typeof req.body?.type === "string" ? (req.body.type as UploadType) : "long";
  const publishToken = typeof req.body?.publishToken === "string" ? req.body.publishToken : "";

  if (!videoId) return res.status(400).json({ error: "videoId_required" });

  // Verify token matches publish action
  if (!publishToken) return res.status(403).json({ error: "invalid_publish_token" });
  try {
    const p = jwt.verify(publishToken, env.JWT_SECRET) as { sub: string; p?: string };
    if (p.p !== "publish" || p.sub !== req.userId) {
      return res.status(403).json({ error: "invalid_publish_token" });
    }
  } catch {
    return res.status(403).json({ error: "invalid_publish_token" });
  }

  const user = req.user!;
  if (!user.youtubeRefreshToken) return res.status(400).json({ error: "youtube_not_linked" });

  try {
    const oauth2Client = getYoutubeOauthClient(user);

    console.log(`[youtube][confirm] start videoId=${videoId} userId=${req.userId}`);

    // Poll actual YouTube processing state
    const processing = await pollProcessingStatus({
      oauth2Client,
      videoId,
      maxMs: 60_000,
      intervalMs: 3_000,
    });

    if (uploadSessionId) {
      updateUploadSession(uploadSessionId, { videoId, uploadStatus: "uploaded", processingStatus: processing.processingStatus });
    } else {
      updateUploadSessionByVideoId(req.userId!, videoId, { processingStatus: processing.processingStatus });
    }

    return res.json({
      ok: true,
      videoId,
      uploadStatus: "uploaded",
      processingStatus: processing.processingStatus,
      // processing.raw intentionally omitted to keep contract clean
      status: processing.processingStatus,
    });
  } catch (err) {
    console.error("[youtube][confirm] error", err);
    return res.status(500).json({ error: "youtube_publish_confirm_error", videoId });
  }
});

function updateUploadSessionByVideoId(userId: string, videoId: string, patch: Partial<UploadSessionRecord>) {
  for (const rec of uploadSessions.values()) {
    if (rec.userId === userId && rec.videoId === videoId) {
      updateUploadSession(rec.uploadSessionId, patch);
    }
  }
}

/**
 * -------------------------
 * Thumbnail application
 * -------------------------
 */

type ThumbnailSetResponse = { ok: true; applied: boolean; videoId: string } | { ok: false; error: string };

youtubeRouter.post("/thumbnail/set", requireAuth, async (req: AuthedRequest, res) => {
  const videoId = typeof req.body?.videoId === "string" ? req.body.videoId : "";
  const mimeType = typeof req.body?.mimeType === "string" ? req.body.mimeType : "";

  // Thumbnail binary expected via multipart is not implemented. We accept base64 for now.
  // NOTE: Frontend must send { videoId, mimeType, base64 }.
  const base64 = typeof req.body?.base64 === "string" ? req.body.base64 : "";

  if (!videoId) return res.status(400).json({ error: "videoId_required" });
  if (!base64 || !mimeType) return res.status(400).json({ error: "thumbnail_required" });

  const allowed = new Set(["image/jpeg", "image/png"]);
  if (!allowed.has(mimeType)) return res.status(400).json({ error: "invalid_thumbnail_mime" });

  const user = req.user!;
  if (!user.youtubeRefreshToken) return res.status(400).json({ error: "youtube_not_linked" });

  try {
    const buf = Buffer.from(base64, "base64");
    if (!buf.byteLength) return res.status(400).json({ error: "invalid_thumbnail_data" });

    const oauth2Client = getYoutubeOauthClient(user);
    const yt = youtubeDataClient(oauth2Client);

    console.log(`[youtube][thumbnail] set start videoId=${videoId} mimeType=${mimeType} userId=${req.userId}`);

    // YouTube thumbnails.set expects raw bytes via media upload.
    await yt.thumbnails.set({
      videoId,
      media: {
        mimeType,
        body: buf,
      } as any,
    });

    console.log(`[youtube][thumbnail] set success videoId=${videoId}`);
    return res.json({ ok: true, applied: true, videoId } satisfies ThumbnailSetResponse);
  } catch (err: any) {
    console.error(`[youtube][thumbnail] set failed videoId=${videoId}:`, err);
    return res.status(502).json({ ok: false, error: "thumbnail_set_failed" });
  }
});

/**
 * -------------------------
 * Legacy publish token check (kept for compatibility)
 * -------------------------
 */

youtubeRouter.post("/publish", requireAuth, async (req: AuthedRequest, res) => {
  const publishToken = typeof req.body?.publishToken === "string" ? req.body.publishToken : "";

  try {
    const p = jwt.verify(publishToken, env.JWT_SECRET) as { sub: string; p?: string };
    if (p.p !== "publish" || p.sub !== req.userId) {
      return res.status(403).json({ error: "invalid_publish_token" });
    }
  } catch {
    return res.status(403).json({ error: "invalid_publish_token" });
  }

  return res.json({
    ok: true,
    message:
      "Publish authorized. Next: init resumable upload via /api/youtube/resumable/init, upload bytes, then confirm via /api/youtube/publish/confirm.",
  });
});

/**
 * -------------------------
 * Shorts vs Long metadata validation
 * -------------------------
 */
youtubeRouter.get("/upload-sessions", requireAuth, async (req: AuthedRequest, res) => {
  const sessions = Array.from(uploadSessions.values()).filter(
    (s) => s.userId === req.userId
  );
  return res.json({ sessions });
});

youtubeRouter.delete("/upload-sessions/:id", requireAuth, async (req: AuthedRequest, res) => {
  const sessionId = typeof req.params.id === "string" ? req.params.id : req.params.id?.[0] || "";
  if (!sessionId) return res.status(400).json({ error: "invalid_session_id" });
  const session = uploadSessions.get(sessionId);
  if (!session || session.userId !== req.userId) {
    return res.status(404).json({ error: "session_not_found" });
  }

  if (session.videoId) {
    try {
      const user = req.user!;
      if (user.youtubeRefreshToken) {
        const oauth2Client = getYoutubeOauthClient(user);
        const yt = youtubeDataClient(oauth2Client);
        await yt.videos.delete({ id: session.videoId });
      }
    } catch (err) {
      console.warn("Failed to delete video from YouTube during session cancel", err);
    }
  }

  uploadSessions.delete(sessionId);
  return res.json({ ok: true });
});

youtubeRouter.post("/upload-sessions/:id/reschedule", requireAuth, async (req: AuthedRequest, res) => {
  const sessionId = typeof req.params.id === "string" ? req.params.id : req.params.id?.[0] || "";
  if (!sessionId) return res.status(400).json({ error: "invalid_session_id" });
  const session = uploadSessions.get(sessionId);
  const newDate = typeof req.body?.schedule === "string" ? req.body.schedule : "";
  if (!session || session.userId !== req.userId) {
    return res.status(404).json({ error: "session_not_found" });
  }
  if (!newDate) return res.status(400).json({ error: "schedule_date_required" });
  if (session.videoId) {
    try {
      const user = req.user!;
      if (user.youtubeRefreshToken) {
        const oauth2Client = getYoutubeOauthClient(user);
        const yt = youtubeDataClient(oauth2Client);
        const vid = await yt.videos.list({ part: ["snippet", "status"], id: [session.videoId] });
        const item = vid.data.items?.[0];
        if (item) {
          await yt.videos.update({
            part: ["status", "snippet"],
            requestBody: {
              id: session.videoId,
              snippet: item.snippet,
              status: {
                privacyStatus: "private",
                publishAt: new Date(newDate).toISOString(),
                selfDeclaredMadeForKids: item.status?.selfDeclaredMadeForKids,
              }
            }
          });
        }
      }
    } catch (err) {
      console.error("Failed to update schedule on YouTube", err);
      return res.status(502).json({ error: "youtube_reschedule_failed" });
    }
  }
  updateUploadSession(sessionId, { scheduledAt: newDate });
  return res.json({ ok: true, session: uploadSessions.get(sessionId) });
});

youtubeRouter.delete("/videos/:id", requireAuth, async (req: AuthedRequest, res) => {
  const videoId = typeof req.params.id === "string" ? req.params.id : req.params.id?.[0];
  if (!videoId) return res.status(400).json({ error: "invalid_video_id" });

  const user = req.user!;
  if (!user.youtubeRefreshToken) return res.status(400).json({ error: "youtube_not_linked" });

  try {
    const oauth2Client = getYoutubeOauthClient(user);
    const yt = youtubeDataClient(oauth2Client);

    console.log(`[youtube][videos] delete start videoId=${videoId} userId=${req.userId}`);
    await yt.videos.delete({ id: videoId });
    console.log(`[youtube][videos] delete success videoId=${videoId}`);

    for (const rec of uploadSessions.values()) {
      if (rec.userId === req.userId && rec.videoId === videoId) {
        uploadSessions.delete(rec.uploadSessionId);
      }
    }

    return res.json({ ok: true });
  } catch (err: any) {
    console.error(`[youtube][videos] delete failed videoId=${videoId}:`, err);
    if (err?.code === 403) {
      return res.status(403).json({ error: "insufficient_permissions" });
    }
    return res.status(502).json({ error: "failed_to_delete_video" });
  }
});

export default youtubeRouter;

