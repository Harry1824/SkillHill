import * as React from "react";
import { Card, CardHeader, CardTitle, CardContent, Badge } from "@skillhill/ui";
import { Trophy, HelpCircle, CheckCircle } from "lucide-react";

const PRIZE_SHARES = [
  { rank: "1st Place", share: "35%", example: "₹297" },
  { rank: "2nd Place", share: "20%", example: "₹170" },
  { rank: "3rd Place", share: "12%", example: "₹102" },
  { rank: "4th Place", share: "8%", example: "₹68" },
  { rank: "5th Place", share: "6%", example: "₹51" },
  { rank: "6th–10th", share: "3.8% each", example: "₹32.30 each" },
];

export default function PrizesPage() {
  return (
    <div className="py-10 sm:py-16">
      <div className="mx-auto max-w-5xl px-4 sm:px-6">
        {/* Header */}
        <div className="mb-10 text-center max-w-2xl mx-auto">
          <span className="text-xs font-semibold uppercase tracking-wider text-orange-400">
            Fair Play &amp; Financial Accounting
          </span>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-zinc-100 sm:text-4xl">
            Prize Distribution &amp; Rules
          </h1>
          <p className="mt-2 text-sm text-zinc-400">
            Guaranteed prize calculations. Transparent, automated, and credited straight to your platform wallet in paise the moment rankings finalize.
          </p>
        </div>

        {/* Prize Pool Breakdown Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-12">
          <Card className="bg-zinc-900/60 border-zinc-800">
            <CardHeader>
              <div className="flex items-center gap-2 mb-1">
                <Trophy className="h-5 w-5 text-orange-400" />
                <CardTitle className="text-base text-zinc-100">
                  Standard ₹20 Contest Payout Model
                </CardTitle>
              </div>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Gross pool is formed by all participant entry fees. A 10% platform fee covers container runner isolation, server compute, and payment processing. 90% is paid out to top performers.
              </p>
            </CardHeader>
            <CardContent>
              <div className="rounded-lg border border-zinc-800 overflow-hidden divide-y divide-zinc-800 text-xs">
                {PRIZE_SHARES.map((item) => (
                  <div
                    key={item.rank}
                    className="flex items-center justify-between px-4 py-2.5 bg-zinc-950/40"
                  >
                    <span className="font-semibold text-zinc-200">{item.rank}</span>
                    <div className="flex items-center gap-3">
                      <span className="text-zinc-400">{item.share}</span>
                      <Badge variant="success" className="tabular-nums font-bold">
                        {item.example}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card className="bg-zinc-900/60 border-zinc-800 flex flex-col justify-between">
            <CardHeader>
              <div className="flex items-center gap-2 mb-1">
                <HelpCircle className="h-5 w-5 text-emerald-400" />
                <CardTitle className="text-base text-zinc-100">
                  Tie-Breaking &amp; Split Principles
                </CardTitle>
              </div>
              <p className="text-xs text-zinc-400 leading-relaxed">
                SkillHill enforces mathematical fairness when competitors achieve identical scores.
              </p>
            </CardHeader>
            <CardContent className="space-y-4 text-xs text-zinc-300">
              <div className="flex items-start gap-2.5 rounded-lg border border-zinc-800/80 bg-zinc-950/30 p-3">
                <CheckCircle className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-zinc-100">Time Penalty Criterion:</span>
                  <p className="text-zinc-400 mt-0.5 leading-relaxed">
                    Ties are broken first by elapsed contest clock time. Every rejected submission incurs an automated penalty time increment.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5 rounded-lg border border-zinc-800/80 bg-zinc-950/30 p-3">
                <CheckCircle className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-zinc-100">Equal Rank Split Formula:</span>
                  <p className="text-zinc-400 mt-0.5 leading-relaxed">
                    If two or more participants have the exact same score and exact penalty time, the prize amounts for their positions are pooled together and divided equally in paise.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5 rounded-lg border border-zinc-800/80 bg-zinc-950/30 p-3">
                <CheckCircle className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-zinc-100">Instant Wallet Credit:</span>
                  <p className="text-zinc-400 mt-0.5 leading-relaxed">
                    Winnings are transferred directly to your SkillHill ledger balance within 5 minutes of contest freeze and settlement.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
