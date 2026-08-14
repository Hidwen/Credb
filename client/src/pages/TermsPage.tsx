export function TermsPage() {
  return (
    <div className="mx-auto max-w-3xl px-6 py-16 text-slate-300 leading-relaxed font-sans">
      <div className="mb-12 border-b border-white/10 pb-8">
        <h1 className="text-4xl font-extrabold text-white tracking-tight">Terms of Service</h1>
        <p className="mt-3 text-sm text-slate-400">Last updated: August 14, 2026</p>
      </div>

      <div className="space-y-8">
        <section>
          <h2 className="text-xl font-bold text-white mb-3">1. Agreement to Terms</h2>
          <p>
            By accessing or using CreDB (the "App", "Service", "we", "us", "our"), you agree to be bound by these Terms of Service. If you do not agree to all of these terms, you are prohibited from using the App. CreDB is designed specifically for solo YouTube content creators to manage, analyze, and publish their media.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-white mb-3">2. Account Credentials & Security</h2>
          <p>
            To use CreDB, you sign in via your Google Account. Your account security is paramount.
          </p>
          <ul className="list-disc pl-5 mt-2 space-y-1">
            <li><strong>C-PIN Protection:</strong> Upon account creation, you must configure a 4-digit C-PIN. This PIN acts as a local authorization key required to publish any content to YouTube.</li>
            <li><strong>Lockout Policy:</strong> To protect against unauthorized access, you are limited to 5 C-PIN attempts. Failing all 5 times triggers a 1-minute lockout. Subsequent failures double the lockout duration.</li>
            <li><strong>Credentials:</strong> You are responsible for keeping your C-PIN confidential and your Google account credentials secure.</li>
          </ul>
        </section>

        <section>
          <h2 className="text-xl font-bold text-white mb-3">3. YouTube API & Channel Integration</h2>
          <p>
            CreDB utilizes YouTube Data API v3 and YouTube Analytics API services to facilitate video uploads, data analytics, and dashboard reporting.
          </p>
          <p className="mt-2">
            By linking your YouTube channel to CreDB, you authorize us to retrieve analytics data and perform publishing operations on your behalf. You can disconnect your YouTube channel at any time from the "Link" page, which immediately destroys all local session OAuth tokens.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-white mb-3">4. Subscription Billing & Manual Renewals</h2>
          <p>
            Premium access to CreDB (including advanced analytics and Thiva AI reports) is billed on a manual renewal basis.
          </p>
          <ul className="list-disc pl-5 mt-2 space-y-1">
            <li><strong>Manual Billings:</strong> CreDB does not perform automated recurring credit card charges. Users purchase time-based access blocks (30 days for monthly tier, 365 days for yearly tier).</li>
            <li><strong>Expiration:</strong> Premium features will automatically return a 402 Payment Required status and lock access once your subscription window expires. You must purchase another block to continue using premium features.</li>
            <li><strong>Pricing:</strong> Pricing packages are subject to change and are dynamically reflected in the App from the server billing config.</li>
          </ul>
        </section>

        <section>
          <h2 className="text-xl font-bold text-white mb-3">5. Disclaimer of Warranties</h2>
          <p>
            The Service is provided on an "AS IS" and "AS AVAILABLE" basis. We disclaim all warranties of any kind, whether express or implied. We do not warrant that the Service will meet your requirements, be uninterrupted, timely, secure, or error-free.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-white mb-3">6. Limitation of Liability</h2>
          <p>
            In no event shall CreDB, its operators, or developers be liable for any indirect, incidental, special, consequential, or punitive damages, including loss of profits, data, use, goodwill, or other intangible losses arising out of your access to or use of the App.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-white mb-3">7. Changes to Terms</h2>
          <p>
            We reserve the right, at our sole discretion, to modify or replace these Terms at any time. Your continued use of the App following any changes constitutes acceptance of those changes.
          </p>
        </section>
      </div>
    </div>
  );
}
