export function PrivacyPage() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-12 text-sm leading-relaxed text-slate-300">
      <h1 className="text-2xl font-semibold text-white">Privacy &amp; GDPR</h1>
      <p className="mt-4">
        CreDB processes only the data required to operate your creator dashboard: Google profile for login, optional
        YouTube tokens for channel actions you authorize, subscription state from PayPal-backed billing, and your C-PIN hash (never
        stored in plain text). Credb can only operate on the user concern and all the activities regulated by the user permission.
        The payment system is handled by PayPal, and the user can manage their subscription through PayPal. CreDB does not store any payment information.
        But the payment or purchase information is  stored in PayPal, and the user can manage their subscription through PayPal. CreDB does not store any payment information.
        Any payments made to the app are non refundable and auto subscription is managaed via Paypal services with the user concern.

      </p>
      <p className="mt-4">
        You may unlink YouTube at any time from the Link page. Export/delete workflows should be completed before
        production launch; this scaffold is for development. Any analytics or channel data isn't stored or used by the app. User privacy is our priority.
        
      </p>
      <p className="mt-4">
        Thiva calls are text-only. Do not paste secrets into chat. Configure retention policies for logs in your hosting
        environment.The users are responsible if they shared their private information with the AI and integral app mechanics.
        Any analytics shared to the Thiva AI for the helpfullness of the user is under the users accept terms and conditons. 
      </p>
    </div>
  );
}
