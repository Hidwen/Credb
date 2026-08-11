const base = import.meta.env.PROD 
  ? "https://server-production-9bd3.up.railway.app" 
  : "";

function getDeviceFingerprint() {
  try {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    let canvasHash = "";
    if (ctx) {
      ctx.textBaseline = "top";
      ctx.font = "14px 'Arial'";
      ctx.textBaseline = "alphabetic";
      ctx.fillStyle = "#f60";
      ctx.fillRect(125, 1, 62, 20);
      ctx.fillStyle = "#069";
      ctx.fillText("credb_fingerprint", 2, 15);
      ctx.fillStyle = "rgba(102, 204, 0, 0.7)";
      ctx.fillText("credb_fingerprint", 4, 17);
      canvasHash = canvas.toDataURL().slice(-100);
    }
    const screenSpec = `${window.screen.width}x${window.screen.height}x${window.screen.colorDepth}`;
    const userAgent = navigator.userAgent;
    const language = navigator.language;
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const raw = `${canvasHash}|${screenSpec}|${userAgent}|${language}|${timezone}`;
    let hash = 0;
    for (let i = 0; i < raw.length; i++) {
      const char = raw.charCodeAt(i);
      hash = (hash << 5) - hash + char;
      hash = hash & hash;
    }
    return Math.abs(hash).toString(16);
  } catch {
    return "fallback-fp";
  }
}

function getDeviceId(): string {
  const match = document.cookie.match(/(?:^|; )creadb_device_id=([^;]*)/);
  const cookieId = match ? decodeURIComponent(match[1]) : null;
  const localId = localStorage.getItem("creadb_device_id");
  const fp = getDeviceFingerprint();
  const finalId = cookieId || localId || `${fp}-${crypto.randomUUID()}`;

  if (localStorage.getItem("creadb_device_id") !== finalId) {
    localStorage.setItem("creadb_device_id", finalId);
  }
  if (!cookieId || cookieId !== finalId) {
    const expires = new Date(Date.now() + 10 * 365 * 24 * 60 * 60 * 1000).toUTCString();
    document.cookie = `creadb_device_id=${encodeURIComponent(finalId)}; path=/; expires=${expires}; SameSite=Lax`;
  }
  return finalId;
}

async function parse(res: Response) {
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

export async function api<T = unknown>(
  path: string,
  init?: RequestInit & { json?: unknown },
): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.json !== undefined) {
    headers.set("Content-Type", "application/json");
  }
  headers.set("x-device-id", getDeviceId());

  const res = await fetch(`${base}${path}`, {
    ...init,
    headers,
    credentials: "include",
    body: init?.json !== undefined ? JSON.stringify(init.json) : init?.body,
  });
  const data = await parse(res);
  if (!res.ok) {
    const err = new Error(typeof data?.error === "string" ? data.error : res.statusText);
    (err as Error & { status?: number; data?: unknown }).status = res.status;
    (err as Error & { data?: unknown }).data = data;
    throw err;
  }
  return data as T;
}
