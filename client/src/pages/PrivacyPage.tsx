export function PrivacyPage() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-12 text-sm leading-relaxed text-slate-300">
      <h1 className="text-2xl font-semibold text-white">Privacy &amp; GDPR</h1>
      <p className="mt-4">
        CreDB processes only the data required to operate your creator dashboard: Google profile for login, optional
        YouTube tokens for channel actions you authorize, subscription state from PayPal-backed billing, and your C-PIN hash (never
        stored in plain text).
      </p>
      <p className="mt-4">
        You may unlink YouTube at any time from the Link page. Export/delete workflows should be completed before
        production launch; this scaffold is for development.
      </p>
      <p className="mt-4">
        Thiva calls are text-only. Do not paste secrets into chat. Configure retention policies for logs in your hosting
        environment.
      </p>
    </div>
  );
}
