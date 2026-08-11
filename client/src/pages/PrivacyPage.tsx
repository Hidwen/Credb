export function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl px-6 py-16 text-slate-300 leading-relaxed font-sans">
      <div className="mb-12 border-b border-white/10 pb-8">
        <h1 className="text-4xl font-extrabold text-white tracking-tight">Privacy Policy</h1>
        <p className="mt-3 text-sm text-slate-400">Last updated: August 11, 2026</p>
      </div>

      <div className="space-y-8">
        <section>
          <h2 className="text-xl font-bold text-white mb-3">1. Information We Collect</h2>
          <p>
            CreDB is dedicated to protecting your privacy while delivering top-tier analytics insights. We process details required to authenticate your account and ensure secure operation of our Solo YouTube Content Creator features:
          </p>
          <ul className="list-disc pl-5 mt-2 space-y-1">
            <li><strong>Google Account Data:</strong> Name, email address, and profile picture for authentication.</li>
            <li><strong>YouTube Integration Data:</strong> Read-only access to YouTube channel details and analytics metrics when you explicitly authorize them. You may revoke access at any time.</li>
            <li><strong>Stripe Payment Data:</strong> Safe transaction metadata to enable subscription periods. CreDB does not store your credit card details.</li>
            <li><strong>Anonymous Anti-Abuse Identifiers:</strong> To protect our free tier services from scripting and credit abuse, we collect your IP address and generate a browser-level device fingerprint (using user-agent, canvas parameters, and screen specifications). This is stored strictly to verify resource utilization.</li>
          </ul>
        </section>

        <section>
          <h2 className="text-xl font-bold text-white mb-3">2. How We Use Your Information</h2>
          <p>
            Your data is used solely to render your personal dashboard, update metrics, manage session states, and prevent resource hijacking.
          </p>
          <ul className="list-disc pl-5 mt-2 space-y-1">
            <li>We do not sell, rent, or trade your Google, YouTube, or analytics details to any third-party advertisers.</li>
            <li>We use anonymized device hashes and IP parameters to enforce credit resets (3 free chats and 1 video report daily) on free accounts.</li>
          </ul>
        </section>

        <section>
          <h2 className="text-xl font-bold text-white mb-3">3. Data Retention and Control</h2>
          <p>
            You control your integrations. Unlinking your YouTube channel deletes all associated OAuth refresh tokens from our database immediately. If you wish to delete your entire CreDB account profile, please contact our support team.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-white mb-3">4. Security Measures</h2>
          <p>
            All network communication is encrypted over HTTPS. Your critical verification credentials (like C-PIN) are stored strictly using secure industry-standard cryptographic hashes (bcryptjs) and cannot be decrypted by us.
          </p>
        </section>
      </div>
    </div>
  );
}
