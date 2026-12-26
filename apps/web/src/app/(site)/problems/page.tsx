"use client";

import * as React from "react";
import Link from "next/link";
import { Input, Badge, Button, EmptyState } from "@skillhill/ui";
import { Search, Code2, ArrowRight, CheckCircle2, Clock, X, ChevronLeft, ChevronRight, SlidersHorizontal } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import type { ProblemSummaryDto } from "@skillhill/contracts";

const TOPIC_TAGS = [
  "Arrays",
  "Hash Table",
  "Dynamic Programming",
  "Strings",
  "Math",
  "Sorting",
  "Two Pointers",
  "Binary Search",
  "Trees",
  "Graphs",
];

export default function ProblemsPage() {
  const { user } = useAuth();
  const [search, setSearch] = React.useState("");
  const [debouncedSearch, setDebouncedSearch] = React.useState("");
  const [difficulty, setDifficulty] = React.useState<"all" | "easy" | "medium" | "hard">("all");
  const [selectedTag, setSelectedTag] = React.useState<string | null>(null);
  const [statusFilter, setStatusFilter] = React.useState<"all" | "solved" | "unsolved">("all");
  const [page, setPage] = React.useState(1);
  const [pageSize] = React.useState(15);

  const [problems, setProblems] = React.useState<ProblemSummaryDto[]>([]);
  const [pagination, setPagination] = React.useState<{
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  }>({
    page: 1,
    limit: 15,
    total: 0,
    totalPages: 1,
  });

  const [isLoading, setIsLoading] = React.useState(true);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [retryCount, setRetryCount] = React.useState(0);

  // Debounce search input
  React.useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  // Reset page when filters change
  const handleDifficultyChange = (diff: "all" | "easy" | "medium" | "hard") => {
    setDifficulty(diff);
    setPage(1);
  };

  const handleTagToggle = (tag: string) => {
    setSelectedTag((prev) => (prev === tag ? null : tag));
    setPage(1);
  };

  React.useEffect(() => {
    let url = `/api/problems?page=${page}&limit=${pageSize}`;
    const params = new URLSearchParams();
    if (difficulty !== "all") params.set("difficulty", difficulty);
    if (debouncedSearch.trim()) params.set("search", debouncedSearch.trim());
    if (selectedTag) params.set("tag", selectedTag);

    const queryString = params.toString();
    if (queryString) url += `&${queryString}`;

    setIsLoading(true);
    apiClient<ProblemSummaryDto[]>(url)
      .then((res) => {
        setProblems(res.data);
        if ((res as any).pagination) {
          setPagination((res as any).pagination);
        }
        setErrorMsg(null);
      })
      .catch((err) => {
        setErrorMsg(err.message || "Failed to load practice problems");
      })
      .finally(() => {
        setIsLoading(false);
      });
  }, [debouncedSearch, difficulty, selectedTag, page, pageSize, retryCount]);

  // Client-side status filter if authenticated
  const filteredProblems = React.useMemo(() => {
    if (!user || statusFilter === "all") return problems;
    if (statusFilter === "solved") return problems.filter((p) => p.userStatus === "solved");
    if (statusFilter === "unsolved") return problems.filter((p) => p.userStatus !== "solved");
    return problems;
  }, [problems, statusFilter, user]);

  return (
    <div className="py-8 sm:py-12">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        {/* Header */}
        <div className="mb-6">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-orange-400">
              Practice Arena
            </span>
            <span className="rounded bg-zinc-800 px-2 py-0.5 text-[10px] font-mono text-zinc-400">
              {pagination.total} Problems
            </span>
          </div>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-zinc-100 sm:text-3xl">
            Algorithmic Practice Library
          </h1>
          <p className="mt-1.5 text-xs sm:text-sm text-zinc-400 max-w-3xl">
            Master data structures, algorithms, and contest patterns with automated host sandbox evaluation and comprehensive test cases.
          </p>
        </div>

        {/* Filter Toolbar */}
        <div className="space-y-4 mb-6">
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
            {/* Difficulty Tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-1 md:pb-0">
              {(["all", "easy", "medium", "hard"] as const).map((diff) => (
                <button
                  key={diff}
                  type="button"
                  onClick={() => handleDifficultyChange(diff)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition-colors shrink-0 ${
                    difficulty === diff
                      ? "bg-zinc-800 text-orange-400 border border-zinc-700 shadow-sm"
                      : "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900 border border-transparent"
                  }`}
                >
                  {diff}
                </button>
              ))}

              {/* Status Filter for Authenticated Players */}
              {user && (
                <div className="ml-2 flex items-center gap-1.5 border-l border-zinc-800 pl-3">
                  {(["all", "solved", "unsolved"] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-medium capitalize transition-colors shrink-0 ${
                        statusFilter === st
                          ? "bg-orange-600/20 text-orange-400 border border-orange-500/30"
                          : "text-zinc-500 hover:text-zinc-300"
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Search Box */}
            <div className="relative w-full md:w-72 shrink-0">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-zinc-500" />
              <Input
                type="text"
                placeholder="Search by title, tag, or slug..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9 pr-8 text-xs h-9 bg-zinc-950 border-zinc-800 focus:border-orange-500 text-zinc-100"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="absolute right-2.5 top-2.5 text-zinc-500 hover:text-zinc-300"
                  aria-label="Clear search"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          {/* Tag Badges Bar */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-2 scrollbar-none">
            <span className="text-[11px] text-zinc-500 font-mono flex items-center gap-1 mr-1 shrink-0">
              <SlidersHorizontal className="h-3 w-3" />
              Tags:
            </span>
            {TOPIC_TAGS.map((tag) => {
              const isSelected = selectedTag === tag;
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => handleTagToggle(tag)}
                  className={`rounded-md px-2 py-0.5 text-[11px] font-mono transition-colors shrink-0 ${
                    isSelected
                      ? "bg-orange-500 text-black font-semibold shadow-sm"
                      : "bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-zinc-200 hover:border-zinc-700"
                  }`}
                >
                  {tag}
                </button>
              );
            })}
            {selectedTag && (
              <button
                type="button"
                onClick={() => setSelectedTag(null)}
                className="text-[11px] text-orange-400 hover:underline shrink-0 ml-1 font-mono"
              >
                Clear tag
              </button>
            )}
          </div>
        </div>

        {/* Problem Table / List */}
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 overflow-hidden shadow-sm">
          {/* Table Header on Desktop */}
          <div className="hidden sm:grid grid-cols-12 items-center bg-zinc-950 px-5 py-3 text-[11px] font-mono uppercase tracking-wider text-zinc-500 border-b border-zinc-800">
            <div className="col-span-1">Status</div>
            <div className="col-span-6">Title &amp; Topics</div>
            <div className="col-span-2 text-center">Difficulty</div>
            <div className="col-span-1 text-center">Acceptance</div>
            <div className="col-span-2 text-right">Action</div>
          </div>

          {isLoading ? (
            <div className="flex flex-col items-center justify-center py-20 gap-3">
              <div className="h-8 w-8 animate-spin rounded-full border-2 border-orange-500 border-t-transparent" />
              <p className="text-xs text-zinc-500 font-mono">Loading problem catalogue...</p>
            </div>
          ) : errorMsg ? (
            <div className="p-8 text-center text-xs text-red-400 space-y-3">
              <p>{errorMsg}</p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setRetryCount((c) => c + 1)}
                className="text-xs"
              >
                Retry
              </Button>
            </div>
          ) : filteredProblems.length > 0 ? (
            <div className="divide-y divide-zinc-800/80">
              {filteredProblems.map((problem) => {
                const isEasy = problem.difficulty === "easy";
                const isMedium = problem.difficulty === "medium";
                const isSolved = problem.userStatus === "solved";
                const isAttempted = problem.userStatus === "attempted";

                return (
                  <div
                    key={problem.id}
                    className="grid grid-cols-1 sm:grid-cols-12 items-start sm:items-center gap-3 sm:gap-4 p-4 sm:px-5 hover:bg-zinc-900/90 transition-colors"
                  >
                    {/* Status Column */}
                    <div className="sm:col-span-1 flex items-center gap-2">
                      {isSolved ? (
                        <span title="Solved" className="inline-flex items-center gap-1 text-emerald-400">
                          <CheckCircle2 className="h-4 w-4" />
                          <span className="sm:hidden text-[10px] font-semibold">Solved</span>
                        </span>
                      ) : isAttempted ? (
                        <span title="Attempted" className="inline-flex items-center gap-1 text-amber-400">
                          <Clock className="h-4 w-4" />
                          <span className="sm:hidden text-[10px] font-semibold">Attempted</span>
                        </span>
                      ) : (
                        <span className="h-2 w-2 rounded-full bg-zinc-700" title="Unsolved" />
                      )}
                    </div>

                    {/* Title and Topics */}
                    <div className="sm:col-span-6">
                      <Link href={`/problems/${problem.slug}`}>
                        <h2 className="text-sm font-semibold text-zinc-100 hover:text-orange-400 transition-colors">
                          {problem.title}
                        </h2>
                      </Link>
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {problem.tags.map((t) => (
                          <span
                            key={t}
                            className="text-[10px] text-zinc-400 bg-zinc-800/80 px-1.5 py-0.5 rounded font-mono"
                          >
                            {t}
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* Difficulty Column */}
                    <div className="sm:col-span-2 sm:text-center">
                      <Badge
                        variant={isEasy ? "success" : isMedium ? "warning" : "danger"}
                        className="text-[10px] uppercase font-bold shrink-0"
                      >
                        {problem.difficulty}
                      </Badge>
                    </div>

                    {/* Acceptance Rate & Solves */}
                    <div className="sm:col-span-1 sm:text-center text-xs font-mono text-zinc-400">
                      <div>{problem.acceptanceRate !== undefined ? `${problem.acceptanceRate}%` : "—"}</div>
                      <div className="text-[10px] text-zinc-500 tabular-nums">
                        {problem.solvedCount.toLocaleString()} solves
                      </div>
                    </div>

                    {/* Action Button */}
                    <div className="sm:col-span-2 flex justify-start sm:justify-end">
                      <Link href={`/problems/${problem.slug}`}>
                        <Button variant="outline" size="sm" className="gap-1.5 text-xs hover:border-orange-500 hover:text-orange-400">
                          <Code2 className="h-3.5 w-3.5 text-orange-400" />
                          <span>Solve</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Button>
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="p-12 text-center">
              <EmptyState
                title="No problems found"
                description="Try modifying your difficulty filter, search query, or tag selection."
                action={
                  <button
                    type="button"
                    onClick={() => {
                      setSearch("");
                      setDifficulty("all");
                      setSelectedTag(null);
                      setStatusFilter("all");
                    }}
                    className="text-xs font-semibold text-orange-400 hover:underline"
                  >
                    Reset all filters
                  </button>
                }
              />
            </div>
          )}

          {/* Pagination Controls */}
          {pagination.totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-zinc-800 bg-zinc-950 px-4 py-3 sm:px-6">
              <span className="text-xs text-zinc-400 font-mono">
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page <= 1 || isLoading}
                  className="h-8 text-xs gap-1"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  <span>Prev</span>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                  disabled={page >= pagination.totalPages || isLoading}
                  className="h-8 text-xs gap-1"
                >
                  <span>Next</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
