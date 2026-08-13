import { useEffect, useRef, useState } from "react";
import { Bot, MessageCircle, SendHorizontal, Sparkles, UserRound, X } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { api } from "../lib/api";

type Msg = { role: "user" | "assistant"; text: string };

const starterPrompts = [
  "What should I improve next?",
  "Explain my recent analytics",
  "Give me 3 video ideas",
];

function renderMessage(text: string) {
  const clean = text
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/__(.*?)__/g, "$1")
    .replace(/^[#]+\s*/gm, "")
    .replace(/^\s*[-*]\s+/gm, "• ");
  return clean.split(/\n{2,}/).map((block, index) => (
    <p key={index} className="mb-2 last:mb-0 whitespace-pre-wrap leading-relaxed">
      {block}
    </p>
  ));
}

export function ThivaDock() {
  const { me } = useAuth();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [msgs, setMsgs] = useState<Msg[]>([
    {
      role: "assistant",
      text: "Hi, I am Thiva. Ask me anything about your channel, ideas, packaging, analytics, or what to do next.",
    },
  ]);
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgs, busy, open]);

  async function send(value = input) {
    const text = value.trim();
    if (!text || busy) return;

    const next = [...msgs, { role: "user" as const, text }];
    setMsgs(next);
    setInput("");
    setBusy(true);

    try {
      const body = {
        messages: next.map((m) => ({ role: m.role, content: m.text })),
      };
      const r = await api<{ reply: string }>("/api/thiva/chat", { method: "POST", json: body });
      setMsgs((m) => [...m, { role: "assistant", text: r.reply }]);
    } catch (e) {
      const err = e as Error & { status?: number };
      if (err.status === 429) {
        setMsgs((m) => [
          ...m,
          {
            role: "assistant",
            text: "You have reached today's free Thiva limit. Please try again tomorrow or upgrade for unlimited access.",
          },
        ]);
        return;
      }
      setMsgs((m) => [
        ...m,
        {
          role: "assistant",
          text:
            err.status === 503
              ? "Thiva is not connected yet. Add NVIDIA_API_KEY in server/.env, then restart the server."
              : "I could not reach the AI service right now. Please try again in a moment.",
        },
      ]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
        }}
        className="fixed bottom-24 right-5 z-40 inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-900 shadow-xl shadow-slate-950/10 transition hover:-translate-y-0.5 hover:bg-slate-50 md:bottom-8 md:right-8"
      >
        <Sparkles className="h-4 w-4" />
        Thiva
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-end bg-black/55 p-3 backdrop-blur-sm md:items-center md:p-8">
          <section className="credb-panel flex h-[min(680px,88vh)] w-full max-w-lg flex-col overflow-hidden rounded-[1.75rem]">
            <header className="border-b border-[var(--color-border)] bg-white/80 px-4 py-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-sky-100 bg-sky-50 text-[var(--color-accent)]">
                    <Bot className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-slate-950">Thiva</div>
                    <div className="text-xs text-slate-500">Private creator assistant</div>
                  </div>
                </div>
                <button
                  type="button"
                  className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-950/5 hover:text-slate-950"
                  onClick={() => setOpen(false)}
                  aria-label="Close Thiva"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </header>

            <div className="flex-1 overflow-y-auto px-4 py-4">
              <div className="space-y-4">
                {msgs.map((m, i) => (
                  <div key={i} className={m.role === "user" ? "flex justify-end" : "flex justify-start"}>
                    <div
                      className={
                        m.role === "user"
                          ? "max-w-[82%] rounded-2xl rounded-tr-md bg-slate-950 px-4 py-3 text-sm font-medium text-white"
                          : "max-w-[88%] rounded-2xl rounded-tl-md border border-[var(--color-border)] bg-white px-4 py-3 text-sm text-slate-700"
                      }
                    >
                      {m.role === "assistant" && (
                        <div className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-[var(--color-accent)]">
                          <MessageCircle className="h-3.5 w-3.5" />
                          Thiva
                        </div>
                      )}
                      {renderMessage(m.text)}
                    </div>
                  </div>
                ))}
                {busy && (
                  <div className="flex justify-start">
                      <div className="rounded-2xl rounded-tl-md border border-[var(--color-border)] bg-white px-4 py-3 text-sm text-slate-600">
                      Thinking...
                    </div>
                  </div>
                )}
                <div ref={endRef} />
              </div>
            </div>

            <div className="border-t border-[var(--color-border)] bg-white/80 p-3">
              <div className="mb-3 flex gap-2 overflow-x-auto pb-1">
                {starterPrompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={busy}
                    onClick={() => void send(prompt)}
                    className="shrink-0 rounded-full border border-[var(--color-border)] bg-white px-3 py-1.5 text-xs text-slate-600 transition hover:border-slate-300 hover:text-slate-950 disabled:opacity-50"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
              <div className="flex items-end gap-2 rounded-2xl border border-[var(--color-border)] bg-white p-2">
                <div className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-950/5 text-slate-500 sm:flex">
                  <UserRound className="h-4 w-4" />
                </div>
                <textarea
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void send();
                    }
                  }}
                  placeholder="Message Thiva..."
                  rows={1}
                  className="max-h-28 min-h-9 flex-1 resize-none bg-transparent px-1 py-2 text-sm text-slate-900 outline-none placeholder:text-slate-400"
                />
                <button
                  type="button"
                  disabled={busy || !input.trim()}
                  onClick={() => void send()}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-950 text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
                  aria-label="Send message"
                >
                  <SendHorizontal className="h-4 w-4" />
                </button>
              </div>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
