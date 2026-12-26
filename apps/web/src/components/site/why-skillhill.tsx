import * as React from "react";
import { Terminal, Shield, Zap, HeartHandshake } from "lucide-react";
import { Card, CardHeader, CardTitle, CardDescription } from "@skillhill/ui";

const FEATURES = [
  {
    icon: Terminal,
    title: "Isolated Code Sandbox",
    description: "Every submission compiles in isolated ephemeral containers with strict memory, CPU, and zero-network security flags.",
  },
  {
    icon: Zap,
    title: "Real-Time Leaderboards",
    description: "Scores update dynamically as test cases evaluate. Follow your rank live as you race against other developers.",
  },
  {
    icon: Shield,
    title: "Double-Entry Ledger Security",
    description: "All deposits, contest fees, and prize distributions are accounted for in paise with atomic MongoDB ACID transactions.",
  },
  {
    icon: HeartHandshake,
    title: "Direct WhatsApp Support",
    description: "Have a contest question or need payment assistance? Get instant answers through our official WhatsApp escalation line.",
  },
];

export function WhySkillHill() {
  return (
    <section className="py-16 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <span className="text-xs font-semibold uppercase tracking-wider text-orange-400">
            Why SkillHill
          </span>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-zinc-100 sm:text-3xl">
            Built for serious solvers
          </h2>
          <p className="mt-2 text-sm text-zinc-400">
            Everything you need to compete at your best — no distractions.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((feature) => {
            const Icon = feature.icon;
            return (
              <Card key={feature.title} className="motion-card animate-fade-in-up">
                <CardHeader>
                  <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg bg-orange-950/60 text-orange-400 border border-orange-800/40">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <CardTitle className="text-base text-zinc-100">{feature.title}</CardTitle>
                  <CardDescription className="text-xs text-zinc-400 mt-2 leading-relaxed">
                    {feature.description}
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
