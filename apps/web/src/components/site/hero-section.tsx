import * as React from "react";
import Link from "next/link";
import { Button } from "@skillhill/ui";
import { ArrowRight, Sparkles } from "lucide-react";

export function HeroSection() {
  return (
    <section className="relative overflow-hidden pt-12 pb-16 md:pt-20 md:pb-24">
      {/* Background Radial Glow */}
      <div
        className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-[500px] w-[600px] rounded-full bg-orange-500/10 blur-[120px]"
        aria-hidden="true"
      />

      <div className="relative mx-auto max-w-4xl px-4 text-center sm:px-6">
        {/* Eyebrow Pill */}
        <div className="inline-flex items-center gap-2 rounded-full border border-orange-500/30 bg-orange-950/40 px-3.5 py-1 text-xs font-medium text-orange-400 shadow-sm mb-6 animate-fade-in-down">
          <Sparkles className="h-3.5 w-3.5 fill-orange-400 text-orange-400" />
          <span>₹20 coding contests · real cash prizes</span>
        </div>

        {/* Hero Headline */}
        <h1 className="text-4xl font-extrabold tracking-tight text-zinc-100 sm:text-6xl sm:leading-none animate-fade-in-up stagger-1">
          Compete. Solve.{" "}
          <span className="bg-gradient-to-r from-orange-500 via-orange-400 to-amber-300 bg-clip-text text-transparent">
            Win real prizes.
          </span>
        </h1>

        {/* Subtitle */}
        <p className="mx-auto mt-6 max-w-2xl text-base text-zinc-400 sm:text-lg leading-relaxed animate-fade-in-up stagger-2">
          Pay ₹20 to enter a timed coding contest, race the clock against other developers, and climb the leaderboard for prize money.
        </p>

        {/* CTA Buttons */}
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3 animate-fade-in-up stagger-3">
          <Link href="/contests">
            <Button
              variant="primary"
              size="lg"
              className="gap-2 font-semibold shadow-lg shadow-orange-600/20 motion-press"
            >
              <span>Browse contests</span>
              <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
          <Link href="/typing-test">
            <Button variant="outline" size="lg" className="border-orange-500/40 text-orange-300 hover:text-orange-200 motion-press">
              <span>Typing speed test</span>
            </Button>
          </Link>
          <Link href="/problems">
            <Button variant="outline" size="lg" className="border-zinc-800 text-zinc-200 motion-press">
              Practice library
            </Button>
          </Link>
        </div>

        {/* 3-Column Stats Box */}
        <div className="mx-auto mt-12 max-w-xl rounded-xl border border-zinc-800 bg-zinc-900/60 p-3 sm:p-5 shadow-sm motion-card animate-fade-in-up stagger-4">
          <div className="grid grid-cols-3 divide-x divide-zinc-800 text-center">
            <div className="px-1.5 sm:px-3">
              <span className="block text-[9px] sm:text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                Contests Hosted
              </span>
              <span className="mt-1 block text-xl sm:text-2xl font-bold tracking-tight text-zinc-100 tabular-nums">
                2
              </span>
            </div>
            <div className="px-1.5 sm:px-3">
              <span className="block text-[9px] sm:text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                Live Prize Pool
              </span>
              <span className="mt-1 block text-xl sm:text-2xl font-bold tracking-tight text-zinc-100 tabular-nums">
                ₹850
              </span>
            </div>
            <div className="px-1.5 sm:px-3">
              <span className="block text-[9px] sm:text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                Entry Fee
              </span>
              <span className="mt-1 block text-xl sm:text-2xl font-bold tracking-tight text-zinc-100 tabular-nums">
                ₹20
              </span>
            </div>
          </div>
        </div>

        {/* Live Announcement Banner */}
        <div className="mx-auto mt-4 max-w-xl rounded-xl border border-zinc-800 bg-zinc-900/40 p-4 text-left transition-colors hover:border-zinc-700">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center rounded px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide bg-teal-950 text-teal-400 border border-teal-800/60">
              Announcement
            </span>
            <span className="text-xs font-semibold text-zinc-200">
              Winter Sprint Challenge is LIVE
            </span>
          </div>
          <p className="mt-1.5 text-xs text-zinc-400">
            90 minutes, 4 problems, ₹80,000 pool — join before the timer starts.
          </p>
          <div className="mt-2">
            <Link
              href="/contests"
              className="inline-flex items-center gap-1 text-xs font-medium text-orange-400 hover:text-orange-300 transition-colors"
            >
              <span>Join now</span>
              <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
