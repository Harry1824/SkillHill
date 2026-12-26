"use client";

import * as React from "react";
import Link from "next/link";
import { Button, Badge, EmptyState } from "@skillhill/ui";
import { BookOpen, CheckCircle2, Clock, ArrowRight, Sparkles, Filter, Layers } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import type { StudyPlanSummaryDto } from "@skillhill/contracts";

export default function StudyPlansPage() {
  const { user } = useAuth();
  const [plans, setPlans] = React.useState<StudyPlanSummaryDto[]>([]);
  const [difficultyFilter, setDifficultyFilter] = React.useState<string>("all");
  const [selectedTopic, setSelectedTopic] = React.useState<string | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const fetchPlans = React.useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const queryParams = new URLSearchParams();
      if (difficultyFilter !== "all") queryParams.set("difficulty", difficultyFilter);
      if (selectedTopic) queryParams.set("topic", selectedTopic);

      const res = await apiClient<StudyPlanSummaryDto[]>(`/api/study-plans?${queryParams.toString()}`);
      if (res.success && Array.isArray(res.data)) {
        setPlans(res.data);
      } else {
        setPlans([]);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to load study plans");
    } finally {
      setIsLoading(false);
    }
  }, [difficultyFilter, selectedTopic]);

  React.useEffect(() => {
    fetchPlans();
  }, [fetchPlans]);

  // Extract unique topics across plans
  const allTopics = React.useMemo(() => {
    const s = new Set<string>();
    for (const p of plans) {
      for (const t of p.topics || []) {
        s.add(t);
      }
    }
    return Array.from(s);
  }, [plans]);

  const difficultyColors: Record<string, string> = {
    beginner: "text-emerald-400 border-emerald-500/40 bg-emerald-950/30",
    intermediate: "text-amber-400 border-amber-500/40 bg-amber-950/30",
    advanced: "text-red-400 border-red-500/40 bg-red-950/30",
  };

  return (
    <div className="min-h-screen bg-background text-zinc-100 pb-20">
      {/* Hero Header */}
      <div className="relative border-b border-zinc-800/80 bg-gradient-to-b from-zinc-950 via-zinc-900/40 to-black py-16 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-orange-500/30 bg-orange-950/30 text-orange-400 text-xs font-mono uppercase tracking-wider">
            <Sparkles className="w-3.5 h-3.5" />
            Curated Learning Paths
          </div>
          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white">
            Skill Hill <span className="text-orange-500">Study Plans</span>
          </h1>
          <p className="max-w-2xl text-zinc-400 text-sm sm:text-base leading-relaxed">
            Follow structured, ordered curricula built entirely around actual Skill Hill algorithmic problems.
            Enroll to track progress authoritatively from your accepted submissions with daily streak milestones.
          </p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 pb-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-zinc-800/80 pb-6">
          {/* Difficulty Toggles */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-mono text-zinc-500 mr-1 flex items-center gap-1">
              <Filter className="w-3 h-3" /> Level:
            </span>
            {["all", "beginner", "intermediate", "advanced"].map((lvl) => (
              <button
                key={lvl}
                onClick={() => setDifficultyFilter(lvl)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-colors ${
                  difficultyFilter === lvl
                    ? "bg-orange-500 text-black font-semibold shadow-sm shadow-orange-500/20"
                    : "bg-zinc-900 text-zinc-400 hover:text-zinc-200 border border-zinc-800"
                }`}
              >
                {lvl}
              </button>
            ))}
          </div>

          {/* Topics Quick Toggles */}
          {allTopics.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-mono text-zinc-500 mr-1">Topic:</span>
              {allTopics.slice(0, 5).map((topic) => (
                <button
                  key={topic}
                  onClick={() => setSelectedTopic(selectedTopic === topic ? null : topic)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-mono transition-colors ${
                    selectedTopic === topic
                      ? "bg-zinc-700 text-orange-400 border border-orange-500/40"
                      : "bg-zinc-900/60 text-zinc-400 border border-zinc-800 hover:bg-zinc-800"
                  }`}
                >
                  {topic}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Plans Grid */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-24 space-y-3">
            <div className="w-8 h-8 rounded-full border-2 border-orange-500 border-t-transparent animate-spin" />
            <p className="text-xs font-mono text-zinc-500">Loading study curricula...</p>
          </div>
        ) : errorMsg ? (
          <div className="p-8 rounded-xl border border-red-900/40 bg-red-950/20 text-center space-y-3">
            <p className="text-sm text-red-400">{errorMsg}</p>
            <Button variant="outline" size="sm" onClick={fetchPlans}>
              Retry
            </Button>
          </div>
        ) : plans.length === 0 ? (
          <EmptyState
            icon={<BookOpen className="w-8 h-8 text-zinc-500" />}
            title="No study plans found"
            description="No published learning paths match your selected filters. Try broadening your criteria."
            action={
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setDifficultyFilter("all");
                  setSelectedTopic(null);
                }}
              >
                Reset Filters
              </Button>
            }
          />

        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {plans.map((plan) => {
              const diffClass = difficultyColors[plan.difficulty] || "text-zinc-400 border-zinc-800 bg-zinc-900";
              const isEnrolled = plan.isEnrolled;
              const progress = plan.progressPercent ?? 0;

              return (
                <div
                  key={plan.id}
                  className="group relative flex flex-col justify-between rounded-xl border border-zinc-800/80 bg-zinc-900/40 hover:bg-zinc-900/80 hover:border-zinc-700 transition-all duration-200 p-6 shadow-sm overflow-hidden"
                >
                  {/* Subtle orange accent glow on hover */}
                  <div className="absolute inset-x-0 -top-px h-px bg-gradient-to-r from-transparent via-orange-500/0 to-transparent group-hover:via-orange-500/40 transition-colors" />

                  <div>
                    {/* Header: Difficulty & Duration */}
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <span
                        className={`text-[11px] font-mono uppercase tracking-wider px-2 py-0.5 rounded border ${diffClass}`}
                      >
                        {plan.difficulty}
                      </span>
                      <div className="flex items-center gap-1 text-[11px] font-mono text-zinc-500">
                        <Clock className="w-3.5 h-3.5" />
                        <span>{plan.estimatedDuration || "Self-Paced"}</span>
                      </div>
                    </div>

                    {/* Title */}
                    <h2 className="text-lg font-bold text-white group-hover:text-orange-400 transition-colors mb-2">
                      {plan.title}
                    </h2>

                    {/* Description */}
                    <p className="text-xs text-zinc-400 line-clamp-3 leading-relaxed mb-4">
                      {plan.description}
                    </p>

                    {/* Topics badges */}
                    <div className="flex flex-wrap gap-1.5 mb-6">
                      {plan.topics.map((topic) => (
                        <span
                          key={topic}
                          className="text-[10px] font-mono px-2 py-0.5 rounded bg-zinc-800/60 text-zinc-400 border border-zinc-800"
                        >
                          {topic}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Footer & Progress */}
                  <div className="pt-4 border-t border-zinc-800/60 space-y-4">
                    {/* Enrolled Progress Bar */}
                    {isEnrolled && (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] font-mono">
                          <span className="text-zinc-400 flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                            {plan.completedProblems ?? 0}/{plan.totalProblems} Solved
                          </span>
                          <span className="text-orange-400 font-semibold">{progress}%</span>
                        </div>
                        <div className="h-1.5 w-full bg-zinc-800 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-orange-500 to-amber-400 transition-all duration-300"
                            style={{ width: `${progress}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {/* Action link */}
                    <Link
                      href={`/study-plans/${plan.slug}`}
                      className="inline-flex w-full items-center justify-between px-4 py-2 rounded-lg bg-zinc-800/80 hover:bg-orange-500 text-zinc-200 hover:text-black text-xs font-semibold tracking-wide transition-all duration-200"
                    >
                      <span>{isEnrolled ? "Continue Learning" : "Explore Plan"}</span>
                      <ArrowRight className="w-4 h-4 ml-2 group-hover:translate-x-0.5 transition-transform" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
