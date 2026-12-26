"use client";

import * as React from "react";
import Link from "next/link";
import { ContestCard } from "./contest-card";
import { JoinContestDialog } from "./join-contest-dialog";
import { ArrowRight, Trophy } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import type { ContestSummaryDto } from "@skillhill/contracts";

export function LiveContestsSection() {
  const [contests, setContests] = React.useState<ContestSummaryDto[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [selectedContest, setSelectedContest] = React.useState<ContestSummaryDto | null>(null);
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [filter, setFilter] = React.useState<"all" | "live" | "upcoming" | "free">("all");

  React.useEffect(() => {
    setIsLoading(true);
    apiClient<ContestSummaryDto[]>("/api/contests?limit=6")
      .then((res) => {
        if (res.data) {
          setContests(res.data);
        }
      })
      .catch(() => setContests([]))
      .finally(() => setIsLoading(false));
  }, []);

  const filteredContests = React.useMemo(() => {
    return contests.filter((c) => {
      if (filter === "live") return c.status === "live";
      if (filter === "upcoming") return c.status === "upcoming" && c.entryFeePaise > 0;
      if (filter === "free") return c.entryFeePaise === 0;
      return true;
    });
  }, [contests, filter]);

  const handleOpenContest = (contest: ContestSummaryDto) => {
    setSelectedContest(contest);
    setDialogOpen(true);
  };

  return (
    <section className="py-16 sm:py-24 border-t border-zinc-900">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        {/* Section Header */}
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-8">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-orange-400">
              The Arena
            </span>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-zinc-100 sm:text-3xl">
              Live &amp; Scheduled Contests
            </h2>
            <p className="mt-1 text-sm text-zinc-400">
              Enter competitive coding tournaments with server-side sandboxed grading
            </p>
          </div>

          <Link
            href="/contests"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-orange-400 hover:text-orange-300 transition-colors"
          >
            <span>View all contests</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {/* Status Filters */}
        <div className="flex items-center gap-2 mb-6">
          {(["all", "live", "upcoming", "free"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition-all motion-press ${
                filter === tab
                  ? "bg-zinc-800 text-orange-400 shadow-sm border border-zinc-700"
                  : "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900 border border-transparent"
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        {/* Contest Cards Grid or Empty State */}
        {isLoading ? (
          <div className="flex items-center justify-center py-16">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-orange-500 border-t-transparent" />
          </div>
        ) : filteredContests.length > 0 ? (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {filteredContests.map((contest) => (
              <ContestCard
                key={contest.id}
                contest={contest}
                onJoinClick={handleOpenContest}
              />
            ))}
          </div>
        ) : (
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-12 text-center">
            <Trophy className="h-8 w-8 text-zinc-600 mx-auto mb-2" />
            <h3 className="text-sm font-semibold text-zinc-300">No active tournaments matching filter</h3>
            <p className="text-xs text-zinc-500 mt-1 max-w-sm mx-auto">
              Check back soon for upcoming competitions or explore the practice arena.
            </p>
            <Link href="/problems" className="inline-block mt-4">
              <span className="text-xs font-semibold text-orange-400 hover:underline">
                Go to Practice Arena →
              </span>
            </Link>
          </div>
        )}
      </div>

      <JoinContestDialog
        contest={selectedContest}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
      />
    </section>
  );
}
