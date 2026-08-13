import { useEffect, useRef, useState } from "react";
import { Navigate, Outlet, Route, Routes, useLocation } from "react-router-dom";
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
  if (loading) return null;
  if (!me) return <Navigate to="/login" replace state={{ from: loc.pathname }} />;
  if (!me.cpinSet && loc.pathname !== "/onboarding/cpin") {
    return <Navigate to="/onboarding/cpin" replace />;
  }
  return <Outlet />;
}

function AppRoutes() {
  const location = useLocation();
  const seenIntroKey = "credb_seen_intro";
  const introDone = useRef(false);
  const [visible, setVisible] = useState(true);
  const [durationMs, setDurationMs] = useState(8000);

  useEffect(() => {
    const firstVisit = !window.localStorage.getItem(seenIntroKey);
    if (firstVisit && !introDone.current) {
      setDurationMs(8000);
      window.localStorage.setItem(seenIntroKey, "1");
      introDone.current = true;
      setVisible(true);
      const t = window.setTimeout(() => setVisible(false), 8500);
      return () => window.clearTimeout(t);
    }
    if (introDone.current) {
      setDurationMs(3000);
      setVisible(true);
      const t = window.setTimeout(() => setVisible(false), 3500);
      return () => window.clearTimeout(t);
    }
    introDone.current = true;
    setVisible(false);
  }, [location.pathname]);

  return (
    <>
      <SplashOverlay visible={visible} durationMs={durationMs} />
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
    </>
  );
}

export function App() {
  return (
    <AuthProvider>
      <AppRoutes />
    </AuthProvider>
  );
}
