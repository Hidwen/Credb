import { useEffect, useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  BadgeCheck,
  Bell,
  Clapperboard,
  Compass,
  CreditCard,
  FileBarChart,
  Link2,
  LineChart,
  LogOut,
  Sparkles,
  UserRound,
  Video,
} from "lucide-react";
import { useAuth } from "../lib/auth";
import { ThivaDock } from "../components/ThivaDock";
import { api } from "../lib/api";

const nav = [
  { to: "/", label: "Publish", icon: Clapperboard },
  { to: "/link", label: "Link", icon: Link2 },
  { to: "/videos", label: "Videos", icon: Video },
  { to: "/analysis", label: "Analysis", icon: LineChart },
  { to: "/report", label: "Report", icon: FileBarChart },
  { to: "/subscription", label: "Premium", icon: CreditCard },
];

export function AppShell() {
  const { me, logout } = useAuth();
  const navi = useNavigate();
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifCount, setNotifCount] = useState(0);
  const [notifications, setNotifications] = useState<{ id: string; title: string; body: string; createdAt: string; seenAt: string | null }[]>([]);

  useEffect(() => {
    if (!me?.premium || !me.youtubeLinked) return;
    void api("/api/analytics/sync", { method: "POST" }).catch(() => {});
  }, [me?.premium, me?.youtubeLinked]);

  useEffect(() => {
    let mounted = true;
    async function loadNotifications() {
      try {
        const res = await api<{ unreadCount: number; items: { id: string; title: string; body: string; createdAt: string; seenAt: string | null }[] }>("/api/notifications");
        if (!mounted) return;
        setNotifCount(res.unreadCount);
        setNotifications(res.items);
      } catch {
        // ignore
      }
    }
    void loadNotifications();
    const timer = setInterval(() => void loadNotifications(), 60000);
    return () => {
      mounted = false;
      clearInterval(timer);
    };
  }, []);

  async function openNotifications() {
    setNotifOpen((v) => !v);
    if (!notifOpen) {
      try {
        await api("/api/notifications/mark-read", { method: "POST" });
        setNotifCount(0);
      } catch {
        // ignore
      }
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col md:flex-row">
      <aside className="hidden w-72 shrink-0 flex-col border-r border-[var(--color-border)] bg-white/75 backdrop-blur-xl md:flex">
        <div className="px-5 py-6">
          <div className="flex items-center gap-3">
            <img src="/credblogo.png" alt="CreDB" className="h-11 w-11 rounded-2xl bg-white p-1.5 shadow-sm" />
            <div>
              <div className="text-xs uppercase tracking-[0.28em] text-[var(--color-muted)]">CreDB</div>
              <div className="mt-1 text-lg font-semibold tracking-[-0.02em] text-slate-950">Creator Dashboard</div>
            </div>
          </div>
        </div>
        <nav className="flex flex-1 flex-col gap-1 px-3 pb-4">
          {nav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/"}
              className={({ isActive }) =>
                [
                  "flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-medium transition",
                  isActive ? "bg-slate-950 text-white shadow-lg shadow-slate-950/10" : "text-slate-600 hover:bg-slate-950/5 hover:text-slate-950",
                ].join(" ")
              }
            >
              <item.icon className="h-4 w-4 opacity-80" />
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="px-5 py-4 text-xs text-slate-500">
          YouTube-only build.{" "}
          <a className="font-medium text-slate-900 underline decoration-slate-300 underline-offset-4 hover:decoration-slate-500" href="/privacy">
            Privacy &amp; GDPR
          </a>
        </div>
      </aside>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="relative flex items-center justify-between border-b border-[var(--color-border)] bg-white/70 px-4 py-3 backdrop-blur-xl md:px-8">
          <div className="flex items-center gap-3 md:hidden">
            <img src="/credblogo.png" alt="CreDB" className="h-9 w-9 rounded-xl bg-white p-1 shadow-sm" />
            <div>
              <div className="text-[11px] uppercase tracking-[0.24em] text-[var(--color-muted)]">CreDB</div>
              <div className="text-sm font-semibold text-slate-950">Creator Dashboard</div>
            </div>
          </div>

          <div className="hidden md:block text-sm text-slate-500">
            Signed in as <span className="font-medium text-slate-900">{me?.email}</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void openNotifications()}
              className="relative inline-flex items-center justify-center rounded-full border border-[var(--color-border)] bg-white px-2.5 py-2 text-slate-700 shadow-sm transition hover:-translate-y-0.5 hover:text-slate-950"
              aria-label="Notifications"
            >
              <Bell className="h-4 w-4" />
              {notifCount > 0 && (
                <span className="absolute -bottom-1 -right-1 flex min-h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white">
                  {notifCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => navi("/subscription")}
              className="relative inline-flex items-center justify-center rounded-full border border-[var(--color-border)] bg-white px-2.5 py-2 text-slate-700 shadow-sm transition hover:-translate-y-0.5 hover:text-slate-950"
              aria-label="Plan"
            >
              <Compass className="h-4 w-4" />
              <span className="absolute -bottom-1 -right-1 flex min-h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-bold text-white">
                {me?.premium ? <BadgeCheck className="h-4 w-4 text-sky-500" /> : <span className="rounded-full bg-slate-950 px-1.5 py-0.5 text-[8px] leading-none text-white">Free</span>}
              </span>
            </button>
            {!me?.premium && (
              <button
                type="button"
                onClick={() => navi("/subscription")}
                className="hidden sm:inline-flex items-center gap-1 rounded-full border border-[var(--color-border)] bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm transition hover:-translate-y-0.5 hover:text-slate-950"
              >
                <Sparkles className="h-3 w-3 text-[var(--color-accent)]" /> Upgrade
              </button>
            )}
            {me?.premium && (
              <span className="hidden sm:inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-1 text-[11px] font-medium text-sky-700">
                <Sparkles className="h-3 w-3" /> Premium
              </span>
            )}
            <div className="flex items-center gap-2 rounded-full border border-[var(--color-border)] bg-white px-1.5 py-1 shadow-sm">
              {me?.picture ? (
                <img src={me.picture} alt="" className="h-8 w-8 rounded-full object-cover" />
              ) : (
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-950/5">
                  <UserRound className="h-4 w-4 text-slate-600" />
                </span>
              )}
              <button
                type="button"
                onClick={() => void logout().then(() => navi("/login"))}
                className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-medium text-slate-600 transition hover:bg-slate-950/5 hover:text-slate-950"
                title="Sign out"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </div>

            {notifOpen && (
              <div className="absolute right-4 top-16 z-50 w-[min(92vw,24rem)] rounded-[1.5rem] border border-[var(--color-border)] bg-white p-3 shadow-2xl shadow-slate-950/10 md:right-8">
                <div className="mb-2 flex items-center justify-between">
                  <div className="text-sm font-semibold text-slate-950">Notifications</div>
                  <button type="button" onClick={() => setNotifOpen(false)} className="text-xs text-slate-500 hover:text-slate-950">
                    Close
                  </button>
                </div>
                <div className="max-h-80 space-y-2 overflow-y-auto">
                  {notifications.length === 0 ? (
                    <div className="rounded-2xl border border-[var(--color-border)] bg-slate-50 p-3 text-xs text-slate-500">
                      No notifications yet.
                    </div>
                  ) : (
                    notifications.map((n) => (
                      <div key={n.id} className="rounded-2xl border border-[var(--color-border)] bg-slate-50 p-3">
                        <div className="text-sm font-medium text-slate-950">{n.title}</div>
                        <div className="mt-1 text-xs leading-relaxed text-slate-600">{n.body}</div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </header>

        <main className="app-content min-h-0 flex-1 overflow-y-auto px-4 py-6 md:px-8">
          <Outlet />
        </main>

        <nav className="grid grid-cols-5 border-t border-[var(--color-border)] bg-white/85 px-1 py-2 text-[11px] text-slate-500 backdrop-blur-xl md:hidden">
          {nav
            .filter((n) => ["/link", "/videos", "/", "/analysis", "/report"].includes(n.to))
            .map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === "/"}
                className={({ isActive }) =>
                  ["flex flex-col items-center gap-1 rounded-xl py-1.5 font-medium", isActive ? "text-slate-950" : "hover:text-slate-800"].join(" ")
                }
              >
                <item.icon className="h-4 w-4" />
                {item.label}
              </NavLink>
            ))}
        </nav>
      </div>
      <ThivaDock />
    </div>
  );
}
