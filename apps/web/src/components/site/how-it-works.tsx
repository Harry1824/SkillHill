import * as React from "react";
import { UserPlus, CreditCard, Clock, Trophy } from "lucide-react";
import { Card, CardHeader, CardTitle, CardDescription } from "@skillhill/ui";

const STEPS = [
  {
    step: "STEP 1",
    icon: UserPlus,
    title: "Create a free account",
    description: "Sign up in seconds. No credit card needed until you join a paid contest.",
  },
  {
    step: "STEP 2",
    icon: CreditCard,
    title: "Join a contest for ₹20",
    description: "Pick a timed contest, pay the entry fee through Razorpay, and lock in your seat.",
  },
  {
    step: "STEP 3",
    icon: Clock,
    title: "Solve under the clock",
    description: "Race through coding problems while the timer runs. Every submission counts.",
  },
  {
    step: "STEP 4",
    icon: Trophy,
    title: "Win real prize money",
    description: "Top the leaderboard when time runs out and prizes are distributed automatically.",
  },
];

export function HowItWorks() {
  return (
    <section className="py-16 sm:py-20 border-t border-zinc-900 bg-zinc-950/40">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <span className="text-xs font-semibold uppercase tracking-wider text-orange-400">
            How It Works
          </span>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-zinc-100 sm:text-3xl">
            From sign-up to payout in four steps
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((step) => {
            const Icon = step.icon;
            return (
              <Card
                key={step.step}
                className="relative overflow-hidden hover:border-zinc-700 transition-colors bg-zinc-900/60"
              >
                <CardHeader className="p-6">
                  {/* Step Orange Icon Box */}
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-orange-600 text-white mb-4 shadow-sm shadow-orange-600/30">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-orange-400">
                    {step.step}
                  </span>
                  <CardTitle className="text-base text-zinc-100 mt-1">
                    {step.title}
                  </CardTitle>
                  <CardDescription className="text-xs text-zinc-400 mt-2 leading-relaxed">
                    {step.description}
                  </CardDescription>
                </CardHeader>
              </Card>
            );
          })}
        </div>
      </div>
    </section>
  );
}
