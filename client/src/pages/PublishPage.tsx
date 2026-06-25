import { useRef, useState, useEffect } from "react";
import { CpinModal } from "../components/CpinModal";
import { api } from "../lib/api";
import { uploadManager, UploadSession } from "../lib/uploadManager";
import {
  UploadCloud,
  FileVideo,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Play,
  FileImage,
  Calendar,
  Clock,
  RefreshCw,
  XCircle,
} from "lucide-react";

const SHORTS_MAX_SECONDS = 180; // 3 minutes

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

export function PublishPage() {
  const [, forceUpdate] = useState({});

  useEffect(() => {
    // Subscribe to background upload updates
    const unsubscribe = uploadManager.subscribe(() => {
      forceUpdate({});
    });
    return unsubscribe;
  }, []);

  const [type, setType] = useState<"long" | "short">("long");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [audience, setAudience] = useState<"kids" | "not_kids">("not_kids");
  const [visibility, setVisibility] = useState<"public" | "unlisted" | "private">("public");
  
  // Custom dropdown schedule picker state
  const [useSchedule, setUseSchedule] = useState(false);
  const [schYear, setSchYear] = useState(new Date().getFullYear());
  const [schMonth, setSchMonth] = useState(new Date().getMonth() + 1);
  const [schDay, setSchDay] = useState(new Date().getDate());
  const [schHour, setSchHour] = useState(12);
  const [schMin, setSchMin] = useState(0);
  const [schAmpm, setSchAmpm] = useState<"AM" | "PM">("PM");

  // Inline Reschedule states
  const [rescheduleSessionId, setRescheduleSessionId] = useState<string | null>(null);
  const [reschYear, setReschYear] = useState(new Date().getFullYear());
  const [reschMonth, setReschMonth] = useState(new Date().getMonth() + 1);
  const [reschDay, setReschDay] = useState(new Date().getDate());
  const [reschHour, setReschHour] = useState(12);
  const [reschMin, setReschMin] = useState(0);
  const [reschAmpm, setReschAmpm] = useState<"AM" | "PM">("PM");

  // Cancel confirmation dialog state
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);

  const [cpinOpen, setCpinOpen] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  // Video File attachment states
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const thumbnailInputRef = useRef<HTMLInputElement>(null);
  const [thumbnailFile, setThumbnailFile] = useState<File | null>(null);
  const [thumbnailPreviewUrl, setThumbnailPreviewUrl] = useState<string | null>(null);

  const [videoDurationSeconds, setVideoDurationSeconds] = useState<number | null>(null);
  const [durationStatus, setDurationStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");

  // Scroll to bottom upload tracker on hash
  useEffect(() => {
    if (window.location.hash === "#uploads") {
      const el = document.getElementById("uploads-tracker-section");
      if (el) {
        el.scrollIntoView({ behavior: "smooth" });
      }
    }
  }, [window.location.hash]);

  // Construct selected scheduled date
  function getScheduledDate(y: number, m: number, d: number, h: number, min: number, ampm: "AM" | "PM"): Date {
    let hour24 = h;
    if (ampm === "PM" && hour24 < 12) hour24 += 12;
    if (ampm === "AM" && hour24 === 12) hour24 = 0;
    return new Date(y, m - 1, d, hour24, min);
  }

  const selectedScheduleDate = getScheduledDate(schYear, schMonth, schDay, schHour, schMin, schAmpm);
  const isScheduleDatePast = useSchedule && selectedScheduleDate.getTime() <= Date.now();

  function formatBytes(bytes: number): string {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const dm = 2;
    const sizes = ["Bytes", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + " " + sizes[i];
  }

  function normalizeTitleFromFileName(file: File): string {
    const baseName = file.name.substring(0, file.name.lastIndexOf(".")) || file.name;
    return baseName
      .split(/[-_\s]+/)
      .filter(Boolean)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(" ");
  }

  async function probeVideoDurationSeconds(file: File) {
    setDurationStatus("loading");
    setVideoDurationSeconds(null);

    return await new Promise<number>((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const video = document.createElement("video");
      video.preload = "metadata";
      video.muted = true;
      video.src = url;

      const cleanup = () => URL.revokeObjectURL(url);

      const onLoaded = () => {
        const d = video.duration;
        cleanup();
        if (!Number.isFinite(d) || d <= 0) {
          setDurationStatus("error");
          reject(new Error("Could not read video duration."));
          return;
        }
        const seconds = Math.round(d);
        setVideoDurationSeconds(seconds);
        setDurationStatus("ready");
        resolve(seconds);
      };

      const onError = () => {
        cleanup();
        setDurationStatus("error");
        reject(new Error("Failed to load video metadata."));
      };

      video.addEventListener("loadedmetadata", onLoaded);
      video.addEventListener("error", onError);
    });
  }

  function handleDragOver(e: React.DragEvent) {
    e.preventDefault();
    setIsDragging(true);
  }

  function handleDragLeave() {
    setIsDragging(false);
  }

  async function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setIsDragging(false);
    setErrorMsg(null);

    const file = e.dataTransfer.files[0];
    if (!file) return;

    if (!file.type.startsWith("video/")) {
      setErrorMsg("Please upload a valid video file (MP4, MOV, MKV, etc.).");
      return;
    }

    setVideoFile(file);
    if (!title) setTitle(normalizeTitleFromFileName(file));

    try {
      await probeVideoDurationSeconds(file);
    } catch (err) {
      setErrorMsg((err as Error).message);
    }
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    setErrorMsg(null);
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("video/")) {
      setErrorMsg("Please upload a valid video file (MP4, MOV, MKV, etc.).");
      return;
    }

    setVideoFile(file);
    if (!title) setTitle(normalizeTitleFromFileName(file));

    try {
      await probeVideoDurationSeconds(file);
    } catch (err) {
      setErrorMsg((err as Error).message);
    }
  }

  function removeFile() {
    setVideoFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    setVideoDurationSeconds(null);
    setDurationStatus("idle");
    setMsg(null);
  }

  function handleThumbnailSelect(e: React.ChangeEvent<HTMLInputElement>) {
    setErrorMsg(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setErrorMsg("Thumbnail must be an image file.");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setErrorMsg("Thumbnail must be <= 2MB.");
      return;
    }

    setThumbnailFile(file);
    if (thumbnailPreviewUrl) URL.revokeObjectURL(thumbnailPreviewUrl);
    const url = URL.createObjectURL(file);
    setThumbnailPreviewUrl(url);
  }

  function removeThumbnail() {
    setThumbnailFile(null);
    if (thumbnailPreviewUrl) URL.revokeObjectURL(thumbnailPreviewUrl);
    setThumbnailPreviewUrl(null);
    if (thumbnailInputRef.current) thumbnailInputRef.current.value = "";
  }

  function validateShortsAgainstDurationOrThrow() {
    if (!videoDurationSeconds || !Number.isFinite(videoDurationSeconds)) {
      throw new Error("Could not determine video duration. Please try another file.");
    }

    if (type === "short") {
      if (videoDurationSeconds > SHORTS_MAX_SECONDS) {
        throw new Error(`Selected Shorts, but video duration is ${videoDurationSeconds}s. YouTube Shorts must be <= ${SHORTS_MAX_SECONDS}s.`);
      }
    }
  }

  function handlePublishTrigger() {
    setErrorMsg(null);
    if (!title.trim()) {
      setErrorMsg("A video title is required before publishing.");
      return;
    }
    if (!videoFile) {
      setErrorMsg("Please attach a video file to publish.");
      return;
    }
    if (durationStatus === "loading") {
      setErrorMsg("Reading video duration… please wait.");
      return;
    }
    if (isScheduleDatePast) {
      setErrorMsg("Scheduled time must be in the future.");
      return;
    }

    try {
      validateShortsAgainstDurationOrThrow();
    } catch (err) {
      setErrorMsg((err as Error).message);
      return;
    }

    setCpinOpen(true);
  }

  async function afterPin(token: string) {
    setCpinOpen(false);
    setMsg(null);
    setErrorMsg(null);

    if (!videoFile) {
      setErrorMsg("No video file attached.");
      return;
    }

    try {
      const scheduleString = useSchedule ? selectedScheduleDate.toISOString() : "";
      
      await uploadManager.startUpload({
        file: videoFile,
        token,
        type,
        title,
        description,
        audience,
        visibility,
        schedule: scheduleString,
      });

      setMsg("Video queued for background upload successfully!");
      removeFile();
      removeThumbnail();
      
      // Auto-scroll to bottoms trackers section
      setTimeout(() => {
        document.getElementById("uploads-tracker-section")?.scrollIntoView({ behavior: "smooth" });
      }, 300);

    } catch (e) {
      const err = e as Error;
      setErrorMsg(err.message || "Failed to initiate background upload.");
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-white">Publish to YouTube</h1>
        <p className="mt-1 text-sm text-slate-400">Upload a video, customize publication metadata, schedule releases, and track active sessions.</p>
      </div>

      {errorMsg && (
        <div className="flex items-center gap-3 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          <AlertCircle className="h-5 w-5 shrink-0 text-red-400" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Drag & Drop Zone */}
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => !videoFile && fileInputRef.current?.click()}
        className={[
          "flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-8 transition cursor-pointer text-center",
          videoFile
            ? "border-emerald-500/30 bg-emerald-500/5 cursor-default"
            : isDragging
              ? "border-cyan-400 bg-cyan-500/10 scale-[1.01]"
              : "border-white/10 bg-[var(--color-surface)]/60 hover:border-cyan-400/30 hover:bg-white/5",
        ].join(" ")}
      >
        <input type="file" ref={fileInputRef} onChange={handleFileSelect} accept="video/*" className="hidden" />

        {!videoFile ? (
          <div className="space-y-3">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-cyan-500/10 text-cyan-300">
              <UploadCloud className="h-6 w-6" />
            </div>
            <div>
              <p className="text-sm font-medium text-white">Drag & drop your video file here</p>
              <p className="mt-1 text-xs text-slate-500">Supports MP4, MOV, MKV of any size</p>
            </div>
            <button
              type="button"
              className="mt-2 rounded-lg bg-white/5 border border-white/10 px-3.5 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/10"
            >
              Browse files
            </button>
          </div>
        ) : (
          <div className="w-full space-y-4">
            <div className="flex items-center justify-between rounded-xl border border-white/10 bg-black/40 p-4">
              <div className="flex items-center gap-3 text-left">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
                  <FileVideo className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-white">{videoFile.name}</p>
                  <p className="text-[11px] text-slate-500">
                    Size: {formatBytes(videoFile.size)} · Type: {videoFile.type || "Video"}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Duration: {videoDurationSeconds ? `${videoDurationSeconds}s` : durationStatus === "loading" ? "Loading…" : "Unknown"}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  removeFile();
                }}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-red-400 transition"
                title="Remove file"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="grid gap-4 rounded-2xl border border-white/10 bg-[var(--color-surface)]/60 p-5 md:grid-cols-2">
        <div className="md:col-span-2">
          <label className="text-xs font-medium text-slate-400">Type</label>
          <div className="mt-2 flex gap-2">
            {([
              ["long", "Long-form"],
              ["short", "Shorts"],
            ] as const).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setType(k)}
                className={[
                  "flex-1 rounded-xl py-2.5 text-sm font-medium transition",
                  type === k ? "bg-cyan-500/20 text-cyan-100 ring-1 ring-cyan-400/40" : "border border-white/10 text-slate-300 hover:bg-white/5",
                ].join(" ")}
              >
                {label}
              </button>
            ))}
          </div>
          {type === "short" && (
            <p className="mt-2 text-[11px] text-slate-500">
              Shorts validation: {SHORTS_MAX_SECONDS}s max.
            </p>
          )}
        </div>

        <div className="md:col-span-2">
          <label className="text-xs font-medium text-slate-400">Title</label>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. My Awesome Creator Workflow"
            className="mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2.5 text-sm outline-none ring-cyan-400/30 focus:ring-2"
          />
        </div>

        <div className="md:col-span-2">
          <label className="text-xs font-medium text-slate-400">Description</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={4}
            placeholder="Provide a search-friendly description of your video, including keywords..."
            className="mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm outline-none ring-cyan-400/30 focus:ring-2"
          />
        </div>

        <div>
          <label className="text-xs font-medium text-slate-400">Audience</label>
          <select
            value={audience}
            onChange={(e) => setAudience(e.target.value as "kids" | "not_kids")}
            className="mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2.5 text-sm outline-none ring-cyan-400/30 focus:ring-2 appearance-none"
          >
            <option value="not_kids">Not made for kids</option>
            <option value="kids">Made for kids</option>
          </select>
        </div>

        <div>
          <label className="text-xs font-medium text-slate-400">Visibility</label>
          <select
            value={visibility}
            onChange={(e) => setVisibility(e.target.value as typeof visibility)}
            className="mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2.5 text-sm outline-none ring-cyan-400/30 focus:ring-2 appearance-none"
          >
            <option value="public">Public</option>
            <option value="unlisted">Unlisted</option>
            <option value="private">Private</option>
          </select>
        </div>

        {/* Schedule Selector Dropdowns */}
        <div className="md:col-span-2 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">Schedule Video Publication</span>
            <input
              type="checkbox"
              checked={useSchedule}
              onChange={(e) => setUseSchedule(e.target.checked)}
              className="h-4 w-4 rounded border-white/10 bg-black/30 text-cyan-400 focus:ring-cyan-400/30"
            />
          </div>

          {useSchedule && (
            <div className="rounded-xl border border-white/5 bg-black/20 p-4 space-y-3">
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[10px] text-slate-500 uppercase tracking-wide">Year</label>
                  <select
                    value={schYear}
                    onChange={(e) => setSchYear(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-white/10 bg-black/40 px-2.5 py-2 text-xs outline-none text-white focus:ring-1 focus:ring-cyan-400"
                  >
                    {[0, 1, 2, 3, 4, 5].map((i) => {
                      const yr = new Date().getFullYear() + i;
                      return <option key={yr} value={yr}>{yr}</option>;
                    })}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] text-slate-500 uppercase tracking-wide">Month</label>
                  <select
                    value={schMonth}
                    onChange={(e) => setSchMonth(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-white/10 bg-black/40 px-2.5 py-2 text-xs outline-none text-white focus:ring-1 focus:ring-cyan-400"
                  >
                    {MONTH_NAMES.map((name, i) => (
                      <option key={i} value={i + 1}>{name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] text-slate-500 uppercase tracking-wide">Day</label>
                  <select
                    value={schDay}
                    onChange={(e) => setSchDay(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-white/10 bg-black/40 px-2.5 py-2 text-xs outline-none text-white focus:ring-1 focus:ring-cyan-400"
                  >
                    {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[10px] text-slate-500 uppercase tracking-wide">Hour</label>
                  <select
                    value={schHour}
                    onChange={(e) => setSchHour(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-white/10 bg-black/40 px-2.5 py-2 text-xs outline-none text-white focus:ring-1 focus:ring-cyan-400"
                  >
                    {Array.from({ length: 12 }, (_, i) => i + 1).map((h) => (
                      <option key={h} value={h}>{h}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] text-slate-500 uppercase tracking-wide">Minute</label>
                  <select
                    value={schMin}
                    onChange={(e) => setSchMin(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-white/10 bg-black/40 px-2.5 py-2 text-xs outline-none text-white focus:ring-1 focus:ring-cyan-400"
                  >
                    {Array.from({ length: 60 }, (_, i) => i).map((m) => (
                      <option key={m} value={m}>{m < 10 ? `0${m}` : m}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] text-slate-500 uppercase tracking-wide">AM / PM</label>
                  <select
                    value={schAmpm}
                    onChange={(e) => setSchAmpm(e.target.value as "AM" | "PM")}
                    className="mt-1 w-full rounded-lg border border-white/10 bg-black/40 px-2.5 py-2 text-xs outline-none text-white focus:ring-1 focus:ring-cyan-400"
                  >
                    <option value="AM">AM</option>
                    <option value="PM">PM</option>
                  </select>
                </div>
              </div>

              {isScheduleDatePast && (
                <div className="text-[11px] text-red-400 flex items-center gap-1.5 font-medium">
                  <AlertCircle className="h-3.5 w-3.5" />
                  <span>Scheduled time must be later than current local time: {new Date().toLocaleString()}</span>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="md:col-span-2">
          <label className="text-xs font-medium text-slate-400">Thumbnail</label>
          <div className="mt-1.5 flex items-center gap-3">
            <input
              ref={thumbnailInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              id="thumb-upload"
              onChange={handleThumbnailSelect}
            />
            <label
              htmlFor="thumb-upload"
              className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 px-4 py-2.5 text-xs font-semibold text-slate-200 cursor-pointer"
            >
              <FileImage className="h-4 w-4 text-cyan-300" />
              <span>Select image file</span>
            </label>
            <span className="text-xs text-slate-500">JPG, PNG up to 2MB</span>
          </div>

          {thumbnailPreviewUrl && (
            <div className="mt-3 flex items-center gap-3">
              <img src={thumbnailPreviewUrl} alt="Thumbnail preview" className="h-20 w-32 rounded-lg object-cover border border-white/10 bg-black/20" />
              <button type="button" onClick={removeThumbnail} className="text-xs rounded-lg px-3 py-2 bg-white/5 border border-white/10 text-slate-300 hover:bg-white/10">
                Remove
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={isScheduleDatePast}
          onClick={handlePublishTrigger}
          className="rounded-2xl bg-gradient-to-r from-cyan-400 to-violet-400 hover:from-cyan-300 hover:to-violet-300 px-6 py-3 text-sm font-semibold text-slate-950 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 shadow-lg shadow-cyan-500/15"
        >
          <Play className="h-4 w-4 text-slate-950 fill-current" />
          <span>Publish…</span>
        </button>
        {msg && <span className="text-sm text-emerald-300 font-medium">{msg}</span>}
      </div>

      <CpinModal open={cpinOpen} onClose={() => setCpinOpen(false)} onVerified={(t) => void afterPin(t)} />

      {/* active uploads & scheduled sections */}
      <div id="uploads-tracker-section" className="space-y-6 border-t border-white/10 pt-8">
        <div>
          <h2 className="text-lg font-bold text-white uppercase tracking-wider">Session Managers</h2>
          <p className="text-xs text-slate-400 mt-0.5">Manage live transfers and rescheduling parameters.</p>
        </div>

        {/* Uploads Section */}
        <div className="space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Uploads</h3>
          {uploadManager.getActiveUploads().length === 0 ? (
            <div className="rounded-xl border border-white/5 bg-black/25 py-6 text-center text-xs text-slate-500">
              No active uploads currently in progress.
            </div>
          ) : (
            <div className="space-y-3">
              {uploadManager.getActiveUploads().map((session) => (
                <div key={session.uploadSessionId} className="rounded-xl border border-white/5 bg-black/30 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-white">{session.title}</p>
                      <p className="text-[10px] text-slate-500 uppercase font-bold tracking-wider">{session.type}-form Video</p>
                    </div>

                    {confirmCancelId === session.uploadSessionId ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setConfirmCancelId(null)}
                          className="rounded-lg bg-white/5 border border-white/5 px-2.5 py-1.5 text-[10px] font-bold text-slate-300 hover:bg-white/10"
                        >
                          Back
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            uploadManager.cancelSession(session.uploadSessionId).catch(() => {});
                            setConfirmCancelId(null);
                          }}
                          className="rounded-lg bg-red-500/10 border border-red-500/20 px-2.5 py-1.5 text-[10px] font-bold text-red-400 hover:bg-red-500/20"
                        >
                          Cancel Uploading
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmCancelId(session.uploadSessionId)}
                        className="rounded-lg bg-white/5 border border-white/5 p-1.5 text-slate-400 hover:text-red-400 hover:bg-white/10 transition"
                        title="Cancel Upload"
                      >
                        <XCircle className="h-4 w-4" />
                      </button>
                    )}
                  </div>

                  {session.error ? (
                    <div className="text-[11px] text-red-400 flex items-center gap-1">
                      <AlertCircle className="h-3.5 w-3.5" />
                      <span>{session.error}</span>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs font-semibold">
                        <span className="text-slate-400">Uploading bytes...</span>
                        <span className="text-cyan-300">{session.progress}%</span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-white/5">
                        <div className="h-full rounded-full bg-cyan-400 transition-all duration-150" style={{ width: `${session.progress}%` }} />
                      </div>
                      <div className="flex justify-between text-[10px] text-slate-500">
                        <span>Speed: {session.speed || "calculating..."}</span>
                        <span>ETA: {session.eta || "calculating..."}</span>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Schedules Section */}
        <div className="space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Schedules</h3>
          {uploadManager.getScheduledVideos().length === 0 ? (
            <div className="rounded-xl border border-white/5 bg-black/25 py-6 text-center text-xs text-slate-500">
              No videos scheduled for publication.
            </div>
          ) : (
            <div className="space-y-3">
              {uploadManager.getScheduledVideos().map((session) => (
                <div key={session.uploadSessionId} className="rounded-xl border border-white/5 bg-black/30 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-white">{session.title}</p>
                      <div className="flex items-center gap-1.5 mt-0.5 text-slate-400">
                        <Calendar className="h-3.5 w-3.5 text-cyan-300" />
                        <span className="text-xs font-mono">{session.scheduledAt ? new Date(session.scheduledAt).toLocaleString() : ""}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {rescheduleSessionId === session.uploadSessionId ? (
                        <button
                          type="button"
                          onClick={() => setRescheduleSessionId(null)}
                          className="rounded-lg bg-white/5 border border-white/5 px-2 py-1 text-[10px] font-bold text-slate-300 hover:bg-white/10"
                        >
                          Cancel Reschedule
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setRescheduleSessionId(session.uploadSessionId);
                            const current = session.scheduledAt ? new Date(session.scheduledAt) : new Date();
                            setReschYear(current.getFullYear());
                            setReschMonth(current.getMonth() + 1);
                            setReschDay(current.getDate());
                            let h = current.getHours();
                            const ampm = h >= 12 ? "PM" : "AM";
                            if (h > 12) h -= 12;
                            if (h === 0) h = 12;
                            setReschHour(h);
                            setReschMin(current.getMinutes());
                            setReschAmpm(ampm);
                          }}
                          className="rounded-lg bg-cyan-500/10 border border-cyan-500/20 px-2 py-1 text-[10px] font-bold text-cyan-300 hover:bg-cyan-500/20 flex items-center gap-1 transition"
                        >
                          <Clock className="h-3 w-3" />
                          <span>Re-schedule</span>
                        </button>
                      )}

                      {confirmCancelId === session.uploadSessionId ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setConfirmCancelId(null)}
                            className="rounded-lg bg-white/5 border border-white/5 px-2 py-1 text-[10px] font-bold text-slate-300 hover:bg-white/10"
                          >
                            Back
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              uploadManager.cancelSession(session.uploadSessionId).catch(() => {});
                              setConfirmCancelId(null);
                            }}
                            className="rounded-lg bg-red-500/10 border border-red-500/20 px-2 py-1 text-[10px] font-bold text-red-400 hover:bg-red-500/20"
                          >
                            Cancel Uploading
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmCancelId(session.uploadSessionId)}
                          className="rounded-lg bg-white/5 border border-white/5 p-1 text-slate-400 hover:text-red-400 hover:bg-white/10 transition"
                          title="Delete Scheduled video"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {rescheduleSessionId === session.uploadSessionId && (
                    <div className="rounded-lg border border-white/5 bg-black/40 p-3 space-y-3">
                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="block text-[9px] text-slate-500 uppercase tracking-wide">Year</label>
                          <select
                            value={reschYear}
                            onChange={(e) => setReschYear(Number(e.target.value))}
                            className="mt-1 w-full rounded-md border border-white/10 bg-black/40 px-2 py-1 text-xs outline-none text-white"
                          >
                            {[0, 1, 2, 3, 4, 5].map((i) => {
                              const yr = new Date().getFullYear() + i;
                              return <option key={yr} value={yr}>{yr}</option>;
                            })}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[9px] text-slate-500 uppercase tracking-wide">Month</label>
                          <select
                            value={reschMonth}
                            onChange={(e) => setReschMonth(Number(e.target.value))}
                            className="mt-1 w-full rounded-md border border-white/10 bg-black/40 px-2 py-1 text-xs outline-none text-white"
                          >
                            {MONTH_NAMES.map((name, i) => (
                              <option key={i} value={i + 1}>{name}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[9px] text-slate-500 uppercase tracking-wide">Day</label>
                          <select
                            value={reschDay}
                            onChange={(e) => setReschDay(Number(e.target.value))}
                            className="mt-1 w-full rounded-md border border-white/10 bg-black/40 px-2 py-1 text-xs outline-none text-white"
                          >
                            {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                              <option key={d} value={d}>{d}</option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="block text-[9px] text-slate-500 uppercase tracking-wide">Hour</label>
                          <select
                            value={reschHour}
                            onChange={(e) => setReschHour(Number(e.target.value))}
                            className="mt-1 w-full rounded-md border border-white/10 bg-black/40 px-2 py-1 text-xs outline-none text-white"
                          >
                            {Array.from({ length: 12 }, (_, i) => i + 1).map((h) => (
                              <option key={h} value={h}>{h}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[9px] text-slate-500 uppercase tracking-wide">Minute</label>
                          <select
                            value={reschMin}
                            onChange={(e) => setReschMin(Number(e.target.value))}
                            className="mt-1 w-full rounded-md border border-white/10 bg-black/40 px-2 py-1 text-xs outline-none text-white"
                          >
                            {Array.from({ length: 60 }, (_, i) => i).map((m) => (
                              <option key={m} value={m}>{m < 10 ? `0${m}` : m}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[9px] text-slate-500 uppercase tracking-wide">AM / PM</label>
                          <select
                            value={reschAmpm}
                            onChange={(e) => setReschAmpm(e.target.value as "AM" | "PM")}
                            className="mt-1 w-full rounded-md border border-white/10 bg-black/40 px-2 py-1 text-xs outline-none text-white"
                          >
                            <option value="AM">AM</option>
                            <option value="PM">PM</option>
                          </select>
                        </div>
                      </div>

                      <div className="flex gap-2 justify-end">
                        <button
                          type="button"
                          onClick={() => {
                            const newSch = getScheduledDate(reschYear, reschMonth, reschDay, reschHour, reschMin, reschAmpm);
                            if (newSch.getTime() <= Date.now()) {
                              alert("Rescheduled time must be in the future.");
                              return;
                            }
                            uploadManager.rescheduleSession(session.uploadSessionId, newSch.toISOString()).catch(() => {});
                            setRescheduleSessionId(null);
                          }}
                          className="rounded-lg bg-cyan-400 hover:bg-cyan-300 px-3 py-1.5 text-[10px] font-bold text-slate-950 flex items-center gap-1 transition"
                        >
                          <RefreshCw className="h-3 w-3" />
                          <span>Confirm</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
