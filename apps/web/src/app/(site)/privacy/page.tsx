import * as React from "react";

export default function PrivacyPage() {
  return (
    <div className="py-10 sm:py-16">
      <div className="mx-auto max-w-3xl px-4 sm:px-6">
        <div className="mb-8">
          <span className="text-xs font-semibold uppercase tracking-wider text-orange-400">
            Legal &amp; Privacy
          </span>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-zinc-100 sm:text-4xl">
            Privacy Policy
          </h1>
          <p className="mt-2 text-xs text-zinc-500">Last updated: October 2026</p>
        </div>

        <div className="prose prose-invert max-w-none text-sm text-zinc-300 space-y-6 leading-relaxed">
          <section>
            <h2 className="text-base font-bold text-zinc-100 mb-2">1. Information We Collect</h2>
            <p>
              When you register on SkillHill, we collect basic account credentials (username, email address, password hash). If you choose to initiate bank or UPI withdrawals for prize payouts exceeding legal thresholds, we collect KYC information (PAN card number, bank account details, and IFSC codes) strictly as mandated by Indian financial compliance laws.
            </p>
          </section>

          <section>
            <h2 className="text-base font-bold text-zinc-100 mb-2">2. How Financial &amp; KYC Data is Protected</h2>
            <p>
              All sensitive KYC data is encrypted at rest using AES-256-GCM encryption before database persistence. Raw PAN and bank account credentials are never transmitted in open API responses. Payment processing is conducted via Razorpay; SkillHill never stores your debit or credit card details on internal servers.
            </p>
          </section>

          <section>
            <h2 className="text-base font-bold text-zinc-100 mb-2">3. Code Submission Data</h2>
            <p>
              Code snippets, test solutions, and execution logs submitted during contests are evaluated in isolated sandboxes and retained for plagiarism detection, contest integrity, and leaderboard auditing.
            </p>
          </section>

          <section>
            <h2 className="text-base font-bold text-zinc-100 mb-2">4. Contact Information</h2>
            <p>
              For data access requests or privacy questions, contact our security officer at{" "}
              <a href="mailto:privacy@skillhill.dev" className="text-orange-400 underline">
                privacy@skillhill.dev
              </a>{" "}
              or message our WhatsApp support line at +91 7479934748.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
