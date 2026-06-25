import { useEffect } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  Clapperboard,
  Link2,
  LineChart,
  FileBarChart,
  Sparkles,
  Video,
  CreditCard,
  LogOut,
  UserRound,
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

  useEffect(() => {
    if (!me?.premium || !me.youtubeLinked) return;
    void api("/api/analytics/sync", { method: "POST" }).catch(() => {
      // best-effort refresh; analytics pages will still work with the latest stored snapshot
    });
  }, [me?.premium, me?.youtubeLinked]);

  return (
    <div className="flex h-full min-h-0 flex-col md:flex-row">
      <aside className="hidden md:flex w-60 shrink-0 flex-col border-r border-[var(--color-border)] bg-[var(--color-surface)]/80 backdrop-blur">
        <div className="px-5 py-6">
          <div className="text-xs uppercase tracking-widest text-[var(--color-muted)]">CreDB</div>
          <div className="mt-1 text-lg font-semibold text-white">Creator Dashboard</div>
        </div>
        <nav className="flex flex-1 flex-col gap-1 px-3 pb-4">
          {nav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/"}
              className={({ isActive }) =>
                [
                  "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition",
                  isActive
                    ? "bg-white/10 text-white shadow-inner shadow-cyan-500/10"
                    : "text-slate-400 hover:bg-white/5 hover:text-white",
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
          <a className="text-cyan-300/80 hover:underline" href="/privacy">
            Privacy &amp; GDPR
          </a>
        </div>
      </aside>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-[var(--color-border)] bg-[var(--color-surface)]/60 px-4 py-3 backdrop-blur md:px-8">
          <div className="md:hidden text-sm font-semibold text-white">CreDB</div>
          <div className="hidden md:block text-sm text-slate-400">
            Signed in as <span className="text-slate-200">{me?.email}</span>
          </div>
          <div className="flex items-center gap-2">
            {me?.premium ? (
              <span className="hidden sm:inline-flex items-center gap-1 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 text-[11px] font-medium text-cyan-200">
                <Sparkles className="h-3 w-3" /> Premium
              </span>
            ) : (
              <button
                type="button"
                onClick={() => navi("/subscription")}
                className="hidden sm:inline-flex rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-medium text-slate-200 hover:bg-white/10"
              >
                Upgrade
              </button>
            )}
            <div className="flex items-center gap-2 rounded-full border border-white/10 bg-white/5 py-1 pl-1 pr-2">
              {me?.picture ? (
                <img src={me.picture} alt="" className="h-8 w-8 rounded-full object-cover" />
              ) : (
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10">
                  <UserRound className="h-4 w-4 text-slate-200" />
                </span>
              )}
              <button
                type="button"
                onClick={() => void logout().then(() => navi("/login"))}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-slate-300 hover:bg-white/10 hover:text-white"
                title="Sign out"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </div>
          </div>
        </header>

        <main className="min-h-0 flex-1 overflow-y-auto px-4 py-6 md:px-8">
          <Outlet />
        </main>

        <nav className="grid grid-cols-5 border-t border-[var(--color-border)] bg-[var(--color-surface)]/95 px-1 py-2 text-[11px] text-slate-400 md:hidden">
          {nav
            .filter((n) => ["/link", "/videos", "/", "/analysis", "/report"].includes(n.to))
            .map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === "/"}
                className={({ isActive }) =>
                  [
                    "flex flex-col items-center gap-1 rounded-lg py-1.5 font-medium",
                    isActive ? "text-cyan-300" : "hover:text-slate-200",
                  ].join(" ")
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
