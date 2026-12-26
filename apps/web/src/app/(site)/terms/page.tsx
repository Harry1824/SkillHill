import * as React from "react";

export default function TermsPage() {
  return (
    <div className="py-10 sm:py-16">
      <div className="mx-auto max-w-3xl px-4 sm:px-6">
        <div className="mb-8">
          <span className="text-xs font-semibold uppercase tracking-wider text-orange-400">
            Terms of Service
          </span>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-zinc-100 sm:text-4xl">
            Skill-Based Platform Terms
          </h1>
          <p className="mt-2 text-xs text-zinc-500">Last updated: October 2026</p>
        </div>

        <div className="prose prose-invert max-w-none text-sm text-zinc-300 space-y-6 leading-relaxed">
          <section>
            <h2 className="text-base font-bold text-zinc-100 mb-2">1. Game of Skill Classification</h2>
            <p>
              SkillHill tournaments are games of pure skill as recognized under applicable Indian legal standards and Supreme Court precedents. Success in our contests depends predominantly on knowledge of data structures, algorithm efficiency, mathematical logic, and coding speed. It does not depend on chance or luck.
            </p>
          </section>

          <section>
            <h2 className="text-base font-bold text-zinc-100 mb-2">2. Eligibility &amp; State Restrictions</h2>
            <p>
              You must be at least 18 years of age to enter paid contests. Users residing in Indian states where skill gaming involving entry fees is restricted by local statute (such as Assam, Odisha, Nagaland, Sikkim, Andhra Pradesh, and Telangana) are eligible to participate only in free practice contests.
            </p>
          </section>

          <section>
            <h2 className="text-base font-bold text-zinc-100 mb-2">3. Entry Fees &amp; Prize Distribution</h2>
            <p>
              Contest entry fees (typically ₹20 / 2,000 paise) are deducted from your platform wallet at registration. All prizes are calculated transparently and credited directly to the winner&apos;s platform wallet upon contest settlement.
            </p>
          </section>

          <section>
            <h2 className="text-base font-bold text-zinc-100 mb-2">4. Fair Play &amp; Anti-Cheating</h2>
            <p>
              Automated plagiarism detection algorithms and AST comparisons evaluate all submitted source code. Use of automated bots, shared accounts, or multi-accounting during live contests results in immediate disqualification and account termination.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
