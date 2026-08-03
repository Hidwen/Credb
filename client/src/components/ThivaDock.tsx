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
    if (!me?.premium) {
      nav("/subscription?reason=thiva");
      setOpen(false);
      return;
    }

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
      if (err.status === 402) {
        nav("/subscription?reason=thiva");
        setOpen(false);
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
          if (!me?.premium) {
            nav("/subscription?reason=thiva");
            return;
          }
          setOpen(true);
        }}
        className="fixed bottom-24 right-5 z-40 inline-flex items-center gap-2 rounded-full border border-cyan-300/35 bg-cyan-300 px-4 py-2 text-sm font-bold text-slate-950 shadow-xl shadow-cyan-500/20 transition hover:bg-cyan-200 md:bottom-8 md:right-8"
      >
        <Sparkles className="h-4 w-4" />
        Thiva
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-end bg-black/55 p-3 backdrop-blur-sm md:items-center md:p-8">
          <section className="flex h-[min(680px,88vh)] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#10141d] shadow-2xl shadow-black/70">
            <header className="border-b border-white/10 bg-gradient-to-r from-cyan-400/12 via-white/[0.03] to-emerald-400/10 px-4 py-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-300/25 bg-cyan-300/10 text-cyan-200">
                    <Bot className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-white">Thiva</div>
                    <div className="text-xs text-slate-400">Private creator assistant</div>
                  </div>
                </div>
                <button
                  type="button"
                  className="rounded-lg p-2 text-slate-400 transition hover:bg-white/10 hover:text-white"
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
                          ? "max-w-[82%] rounded-2xl rounded-tr-md bg-cyan-300 px-4 py-3 text-sm font-medium text-slate-950"
                          : "max-w-[88%] rounded-2xl rounded-tl-md border border-white/10 bg-white/[0.045] px-4 py-3 text-sm text-slate-100"
                      }
                    >
                      {m.role === "assistant" && (
                        <div className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-cyan-200/80">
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
                    <div className="rounded-2xl rounded-tl-md border border-white/10 bg-white/[0.045] px-4 py-3 text-sm text-slate-300">
                      Thinking...
                    </div>
                  </div>
                )}
                <div ref={endRef} />
              </div>
            </div>

            <div className="border-t border-white/10 bg-black/20 p-3">
              <div className="mb-3 flex gap-2 overflow-x-auto pb-1">
                {starterPrompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={busy}
                    onClick={() => void send(prompt)}
                    className="shrink-0 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs text-slate-300 transition hover:border-cyan-300/40 hover:text-white disabled:opacity-50"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
              <div className="flex items-end gap-2 rounded-2xl border border-white/10 bg-[#080b10] p-2">
                <div className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/[0.04] text-slate-400 sm:flex">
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
                  className="max-h-28 min-h-9 flex-1 resize-none bg-transparent px-1 py-2 text-sm text-slate-100 outline-none placeholder:text-slate-500"
                />
                <button
                  type="button"
                  disabled={busy || !input.trim()}
                  onClick={() => void send()}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-cyan-300 text-slate-950 transition hover:bg-cyan-200 disabled:cursor-not-allowed disabled:opacity-40"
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
