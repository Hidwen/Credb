import { api } from "./api";

export type UploadSession = {
  uploadSessionId: string;
  videoId: string | null;
  uploadStatus: "uploading" | "uploaded" | "failed";
  processingStatus: "uploaded" | "processing" | "failed";
  type: "long" | "short";
  title: string;
  description: string;
  audience: "kids" | "not_kids";
  visibility: "public" | "unlisted" | "private";
  scheduledAt: string | null;
  progress: number;
  speed: string;
  eta: string;
  error?: string;
  xhr?: XMLHttpRequest;
};

type Subscriber = () => void;

class UploadManager {
  private sessions: UploadSession[] = [];
  private subscribers: Set<Subscriber> = new Set();
  private isFetched = false;

  constructor() {
    // Fetch initial state of sessions from backend on load
    if (typeof window !== "undefined") {
      this.fetchSessions().catch(() => {});
    }
  }

  async fetchSessions() {
    try {
      const data = await api<{ sessions: any[] }>("/api/youtube/upload-sessions");
      const mapped = data.sessions.map((s) => ({
        uploadSessionId: s.uploadSessionId,
        videoId: s.videoId,
        uploadStatus: s.uploadStatus,
        processingStatus: s.processingStatus,
        type: s.type,
        title: s.title,
        description: s.description || "",
        audience: s.audience || "not_kids",
        visibility: s.visibility || "public",
        scheduledAt: s.scheduledAt,
        progress: s.uploadStatus === "uploaded" ? 100 : 0,
        speed: "",
        eta: "",
      }));
      this.sessions = mapped;
      this.isFetched = true;
      this.notify();
    } catch (err) {
      console.error("Failed to fetch upload sessions", err);
    }
  }

  subscribe(sub: Subscriber) {
    this.subscribers.add(sub);
    // Fetch if not already fetched to keep current
    if (!this.isFetched) {
      this.fetchSessions().catch(() => {});
    }
    return () => {
      this.subscribers.delete(sub);
    };
  }

  private notify() {
    this.subscribers.forEach((sub) => {
      try {
        sub();
      } catch (err) {
        console.error("Error running subscriber", err);
      }
    });
  }

  getSessions() {
    return this.sessions;
  }

  getActiveUploads() {
    return this.sessions.filter((s) => s.uploadStatus === "uploading");
  }

  getScheduledVideos() {
    return this.sessions.filter((s) => s.scheduledAt && new Date(s.scheduledAt).getTime() > Date.now());
  }

  async startUpload(args: {
    file: File;
    token: string;
    type: "long" | "short";
    title: string;
    description: string;
    audience: "kids" | "not_kids";
    visibility: "public" | "unlisted" | "private";
    schedule: string;
  }) {
    const active = this.getActiveUploads();
    if (active.length >= 2) {
      throw new Error("Only 2 videos can be uploaded at single time.");
    }

    if (args.schedule) {
      const scheduled = this.getScheduledVideos();
      if (scheduled.length >= 7) {
        throw new Error("Only 7 videos can be scheduled at single time.");
      }
    }

    // 1. Initialize resumable upload on backend
    const init = await api<{ uploadUrl: string; uploadSessionId: string }>("/api/youtube/resumable/init", {
      method: "POST",
      json: {
        publishToken: args.token,
        type: args.type,
        title: args.title,
        description: args.description,
        audience: args.audience,
        visibility: args.visibility,
        schedule: args.schedule,
      },
    });

    const newSession: UploadSession = {
      uploadSessionId: init.uploadSessionId,
      videoId: null,
      uploadStatus: "uploading",
      processingStatus: "processing",
      type: args.type,
      title: args.title,
      description: args.description,
      audience: args.audience,
      visibility: args.visibility,
      scheduledAt: args.schedule || null,
      progress: 0,
      speed: "",
      eta: "",
    };

    // 2. Perform the upload stream directly to server via XHR
    const xhr = new XMLHttpRequest();
    newSession.xhr = xhr;
    this.sessions = [newSession, ...this.sessions];
    this.notify();

    xhr.open("POST", "/api/youtube/resumable/upload");
    xhr.setRequestHeader("Content-Type", "application/octet-stream");
    xhr.setRequestHeader("x-upload-url", init.uploadUrl);
    xhr.setRequestHeader("x-content-type", args.file.type || "video/*");
    xhr.setRequestHeader("x-title", args.title);
    xhr.setRequestHeader("x-video-type", args.type);
    xhr.setRequestHeader("x-upload-session-id", init.uploadSessionId);
    xhr.setRequestHeader("content-length", String(args.file.size));

    const startTime = Date.now();

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        const percent = Math.round((event.loaded / event.total) * 100);
        newSession.progress = percent;

        const now = Date.now();
        const elapsed = (now - startTime) / 1000;
        const bytesPerSecond = event.loaded / elapsed;

        if (bytesPerSecond > 1024 * 1024) {
          newSession.speed = (bytesPerSecond / (1024 * 1024)).toFixed(2) + " MB/s";
        } else if (bytesPerSecond > 1024) {
          newSession.speed = (bytesPerSecond / 1024).toFixed(2) + " KB/s";
        } else {
          newSession.speed = bytesPerSecond.toFixed(2) + " B/s";
        }

        const remainingBytes = event.total - event.loaded;
        const remainingSeconds = bytesPerSecond > 0 ? remainingBytes / bytesPerSecond : 0;
        if (remainingSeconds > 0) {
          const m = Math.floor(remainingSeconds / 60);
          const s = Math.floor(remainingSeconds % 60);
          newSession.eta = `${m}m ${s}s`;
        } else {
          newSession.eta = "0s";
        }

        this.notify();
      }
    };

    const finishUpload = async (videoId: string) => {
      newSession.uploadStatus = "uploaded";
      newSession.videoId = videoId;
      this.notify();

      try {
        const confirm = await api<{ status: string; videoId: string }>("/api/youtube/publish/confirm", {
          method: "POST",
          json: {
            videoId,
            uploadSessionId: init.uploadSessionId,
            type: args.type,
            publishToken: args.token,
          },
        });
        newSession.processingStatus = confirm.status as any;
        this.notify();
      } catch (err) {
        console.error("Confirm failed", err);
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const res = JSON.parse(xhr.responseText);
          if (res && res.videoId) {
            finishUpload(res.videoId).catch(() => {});
          } else {
            newSession.uploadStatus = "failed";
            newSession.error = "Missing video ID in response";
            this.notify();
          }
        } catch {
          newSession.uploadStatus = "failed";
          newSession.error = "Failed to parse server response";
          this.notify();
        }
      } else {
        newSession.uploadStatus = "failed";
        newSession.error = `Upload failed: Status ${xhr.status}`;
        this.notify();
      }
    };

    xhr.onerror = () => {
      newSession.uploadStatus = "failed";
      newSession.error = "Network error during upload";
      this.notify();
    };

    xhr.onabort = () => {
      newSession.uploadStatus = "failed";
      newSession.error = "Upload canceled";
      this.notify();
    };

    xhr.send(args.file);
  }

  async cancelSession(uploadSessionId: string) {
    const session = this.sessions.find((s) => s.uploadSessionId === uploadSessionId);
    if (session) {
      if (session.xhr) {
        session.xhr.abort();
      }
      try {
        await api(`/api/youtube/upload-sessions/${encodeURIComponent(uploadSessionId)}`, {
          method: "DELETE",
        });
      } catch (err) {
        console.error("Failed to cancel upload session on server", err);
      }
      this.sessions = this.sessions.filter((s) => s.uploadSessionId !== uploadSessionId);
      this.notify();
    }
  }

  async rescheduleSession(uploadSessionId: string, newDate: string) {
    const session = this.sessions.find((s) => s.uploadSessionId === uploadSessionId);
    if (session) {
      const data = await api<{ session: any }>(`/api/youtube/upload-sessions/${encodeURIComponent(uploadSessionId)}/reschedule`, {
        method: "POST",
        json: { schedule: newDate },
      });
      session.scheduledAt = data.session.scheduledAt;
      this.notify();
    }
  }
}

export const uploadManager = new UploadManager();
