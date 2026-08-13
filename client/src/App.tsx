import { Navigate, Outlet, Route, Routes, useLocation } from "react-router-dom";
import { Sparkles } from "lucide-react";
import { AuthProvider, useAuth } from "./lib/auth";
import { AppShell } from "./layout/AppShell";
import { LoginPage } from "./pages/LoginPage";
import { CpinOnboardingPage } from "./pages/CpinOnboardingPage";
import { PublishPage } from "./pages/PublishPage";
import { LinkPage } from "./pages/LinkPage";
import { VideosPage } from "./pages/VideosPage";
import { VideoDetailPage } from "./pages/VideoDetailPage";
import { AnalysisPage } from "./pages/AnalysisPage";
import { ReportPage } from "./pages/ReportPage";
import { SubscriptionPage } from "./pages/SubscriptionPage";
import { PrivacyPage } from "./pages/PrivacyPage";
import { SplashOverlay } from "./components/SplashOverlay";
import { TermsPage } from "./pages/TermsPage";

function RequireAuth() {
  const { me, loading } = useAuth();
  const loc = useLocation();
  if (loading) {
    return (
      <div className="flex h-full items-center justify-center px-6">
        <div className="credb-panel credb-glow w-full max-w-sm rounded-[2rem] px-6 py-8 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-white shadow-sm">
            <img src="/credblogo.png" alt="CreDB" className="h-11 w-11 object-contain" />
          </div>
          <div className="mt-5 inline-flex items-center gap-2 rounded-full border border-sky-500/15 bg-sky-500/8 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.3em] text-sky-700">
            <Sparkles className="h-3.5 w-3.5" />
            Loading workspace
          </div>
          <div className="mt-4 text-2xl font-semibold tracking-tight text-slate-950">Preparing CreDB</div>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Syncing your creator dashboard, notifications, and premium state.
          </p>
          <div className="mt-6 h-1.5 overflow-hidden rounded-full bg-slate-200">
            <div className="h-full w-3/5 rounded-full bg-gradient-to-r from-sky-500 via-cyan-400 to-blue-500 animate-credb-pulse" />
          </div>
        </div>
      </div>
    );
  }
  if (!me) return <Navigate to="/login" replace state={{ from: loc.pathname }} />;
  if (!me.cpinSet && loc.pathname !== "/onboarding/cpin") {
    return <Navigate to="/onboarding/cpin" replace />;
  }
  return <Outlet />;
}

export function App() {
  return (
    <AuthProvider>
      <SplashOverlay />
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/privacy" element={<PrivacyPage />} />
        <Route element={<RequireAuth />}>
          <Route path="/onboarding/cpin" element={<CpinOnboardingPage />} />
          <Route element={<AppShell />}>
            <Route index element={<PublishPage />} />
            <Route path="link" element={<LinkPage />} />
            <Route path="videos" element={<VideosPage />} />
            <Route path="videos/:id" element={<VideoDetailPage />} />
            <Route path="analysis" element={<AnalysisPage />} />
            <Route path="report" element={<ReportPage />} />
            <Route path="subscription" element={<SubscriptionPage />} />
            <Route path="terms" element={<TermsPage />} />
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AuthProvider>
  );
}
