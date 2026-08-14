import { Navigate, Outlet, Route, Routes, useLocation } from "react-router-dom";
import { AuthProvider, useAuth } from "./lib/auth";
import { AppShell } from "./layout/AppShell";
import { LoginPage } from "./pages/LoginPage";
import { AuthCallbackPage } from "./pages/AuthCallbackPage";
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
      <div className="flex h-full items-center justify-center text-slate-400 text-sm">Loading CreDB…</div>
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
        <Route path="/auth/callback" element={<AuthCallbackPage />} />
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
