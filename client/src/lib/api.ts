export const API_ORIGIN = (
  import.meta.env.VITE_API_ORIGIN ||
  (import.meta.env.PROD ? "https://server-production-9bd3.up.railway.app" : "")
).replace(/\/$/, "");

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
  const res = await fetch(`${API_ORIGIN}${path}`, {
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
