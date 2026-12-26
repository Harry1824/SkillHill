"use client";

import * as React from "react";
import { ContestCard } from "../../../components/site/contest-card";
import { JoinContestDialog } from "../../../components/site/join-contest-dialog";
import { Input, EmptyState } from "@skillhill/ui";
import { Search, Trophy } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import type { ContestSummaryDto } from "@skillhill/contracts";

export default function ContestsPage() {
  const [search, setSearch] = React.useState("");
  const [activeTab, setActiveTab] = React.useState<"all" | "live" | "upcoming" | "virtual" | "free">("all");
  const [contests, setContests] = React.useState<ContestSummaryDto[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const [selectedContest, setSelectedContest] = React.useState<ContestSummaryDto | null>(null);
  const [dialogOpen, setDialogOpen] = React.useState(false);

  const fetchContests = React.useCallback(() => {
    setIsLoading(true);
    if (activeTab === "virtual") {
      apiClient<any[]>("/api/contests/virtual/eligible")
        .then((res) => {
          // Map to ContestSummaryDto format
          const formatted: ContestSummaryDto[] = (res.data || []).map((c: any) => ({
            id: c.id,
            title: c.title,
            slug: c.slug,
            description: c.description || "",
            status: "ended" as const,
            startTime: c.startTime,
            endTime: c.endTime,
            durationMinutes: c.durationMinutes,
            entryFeePaise: 0,
            prizePoolPaise: 0,
            currentParticipants: c.problemCount || 0,
            isRegistered: false,
          }));
          setContests(formatted);
          setErrorMsg(null);
        })
        .catch((err) => {
          setErrorMsg(err.message || "Failed to load virtual contests");
        })
        .finally(() => {
          setIsLoading(false);
        });
      return;
    }

    let url = "/api/contests";
    if (activeTab === "live" || activeTab === "upcoming") {
      url += `?status=${activeTab}`;
    }

    apiClient<ContestSummaryDto[]>(url)
      .then((res) => {
        setContests(res.data);
        setErrorMsg(null);
      })
      .catch((err) => {
        setErrorMsg(err.message || "Failed to load contests");
      })
      .finally(() => {
        setIsLoading(false);
      });
  }, [activeTab]);

  React.useEffect(() => {
    fetchContests();
  }, [fetchContests]);

  const filtered = React.useMemo(() => {
    return contests.filter((c) => {
      const matchesSearch = c.title.toLowerCase().includes(search.toLowerCase());
      if (!matchesSearch) return false;
      if (activeTab === "free") return c.entryFeePaise === 0;
      return true;
    });
  }, [contests, search, activeTab]);

  return (
    <div className="py-10 sm:py-16">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        {/* Page Header */}
        <div className="mb-8">
          <span className="text-xs font-semibold uppercase tracking-wider text-orange-400">
            Competitions
          </span>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-zinc-100 sm:text-4xl">
            Tournament Arena
          </h1>
          <p className="mt-2 text-sm text-zinc-400 max-w-2xl">
            Enter live coding battles, attempt past contests in realistic virtual timed sessions, and demonstrate your algorithmic mastery.
          </p>
        </div>

        {/* Filters and Search Toolbar */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mb-8">
          {/* Status Tabs */}
          <div className="flex items-center gap-2 w-full sm:w-auto overflow-x-auto scrollbar-none pb-1 sm:pb-0">
            {(["all", "live", "upcoming", "virtual", "free"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition-colors whitespace-nowrap ${
                  activeTab === tab
                    ? "bg-zinc-800 text-orange-400 border border-zinc-700 shadow-sm"
                    : "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900"
                }`}
              >
                {tab === "virtual" ? "Virtual & Upsolve" : tab}
              </button>
            ))}
          </div>

          {/* Search Box */}
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-zinc-500" />
            <Input
              type="text"
              placeholder="Search tournaments..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 text-xs h-9"
            />
          </div>
        </div>

        {/* Loading / Error / Contests Grid */}
        {isLoading ? (
          <div className="flex items-center justify-center py-20">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-orange-500 border-t-transparent" />
          </div>
        ) : errorMsg ? (
          <div className="p-8 text-center text-xs text-red-400">
            <p>{errorMsg}</p>
          </div>
        ) : filtered.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filtered.map((contest) => (
              <ContestCard
                key={contest.id}
                contest={contest}
                onJoinClick={(c) => {
                  setSelectedContest(c);
                  setDialogOpen(true);
                }}
              />
            ))}
          </div>
        ) : (
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-12">
            <EmptyState
              title="No tournaments found"
              description="There are no contests matching your current filter criteria."
              action={
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setActiveTab("all");
                  }}
                  className="text-xs font-semibold text-orange-400 hover:underline"
                >
                  Reset filters
                </button>
              }
            />
          </div>
        )}

        {/* Join Contest Dialog */}
        <JoinContestDialog
          contest={selectedContest}
          open={dialogOpen}
          onOpenChange={(open) => {
            setDialogOpen(open);
            if (!open) {
              fetchContests();
            }
          }}
        />
      </div>
    </div>
  );
}
