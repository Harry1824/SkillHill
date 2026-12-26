"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Button, Badge } from "@skillhill/ui";
import {
  BookOpen,
  CheckCircle2,
  Clock,
  ArrowRight,
  Flame,
  ChevronLeft,
  Share2,
  LogOut,
  Sparkles,
  Layers,
  Circle,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import type { StudyPlanDto, StudyPlanEnrollmentDto } from "@skillhill/contracts";

export default function StudyPlanDetailPage() {
  const params = useParams();
  const slug = params?.slug as string;
  const router = useRouter();
  const { user } = useAuth();

  const [plan, setPlan] = React.useState<StudyPlanDto | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [isEnrolling, setIsEnrolling] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = React.useState<string | null>(null);

  const fetchPlan = React.useCallback(async () => {
    if (!slug) return;
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const res = await apiClient<StudyPlanDto>(`/api/study-plans/${slug}`);
      if (res.success && res.data) {
        setPlan(res.data);
      } else {
        setErrorMsg("Study plan not found");
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to load study plan curriculum");
    } finally {
      setIsLoading(false);
    }
  }, [slug]);

  React.useEffect(() => {
    fetchPlan();
  }, [fetchPlan]);

  const handleEnroll = async () => {
    if (!user) {
      router.push(`/login?redirect=/study-plans/${slug}`);
      return;
    }
    if (!plan) return;

    setIsEnrolling(true);
    setErrorMsg(null);
    try {
      const res = await apiClient<StudyPlanEnrollmentDto>(`/api/study-plans/${plan.id}/enroll`, {
        method: "POST",
      });
      if (res.success) {
        setActionSuccess("Enrolled successfully! Your progress will update automatically from accepted submissions.");
        await fetchPlan();
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to enroll in study plan");
    } finally {
      setIsEnrolling(false);
    }
  };

  const handleLeavePlan = async () => {
    if (!plan || !confirm("Are you sure you want to leave this study plan? Your solved problem history will be preserved.")) {
      return;
    }
    try {
      const res = await apiClient<{ success: boolean }>(`/api/study-plans/${plan.id}/archive`, {
        method: "POST",
      });
      if (res.success) {
        setActionSuccess("Plan archived. You can re-enroll at any time.");
        await fetchPlan();
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to archive study plan");
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background text-zinc-100 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 rounded-full border-2 border-orange-500 border-t-transparent animate-spin" />
          <p className="text-xs font-mono text-zinc-500">Loading curriculum...</p>
        </div>
      </div>
    );
  }

  if (errorMsg || !plan) {
    return (
      <div className="min-h-screen bg-background text-zinc-100 flex items-center justify-center p-4">
        <div className="max-w-md w-full p-8 rounded-xl border border-red-900/40 bg-zinc-950 text-center space-y-4">
          <p className="text-sm text-red-400">{errorMsg || "Study plan not found"}</p>
          <Link
            href="/study-plans"
            className="inline-flex items-center gap-2 text-xs font-mono text-orange-400 hover:underline"
          >
            <ChevronLeft className="w-4 h-4" /> Back to Study Plans
          </Link>
        </div>
      </div>
    );
  }

  const enrollment = plan.enrollment;
  const isEnrolled = !!enrollment && enrollment.status === "active";
  const progressPercent = enrollment?.progressPercent ?? 0;
  const solvedCount = enrollment?.solvedProblemIds?.length ?? 0;

  // Find next unsolved problem for quick resume
  let nextUnsolvedSlug: string | null = null;
  for (const sec of plan.sections) {
    for (const p of sec.problems) {
      if (!p.isSolved && !nextUnsolvedSlug) {
        nextUnsolvedSlug = p.slug;
        break;
      }
    }
    if (nextUnsolvedSlug) break;
  }

  const difficultyColors: Record<string, string> = {
    beginner: "text-emerald-400 border-emerald-500/40 bg-emerald-950/30",
    intermediate: "text-amber-400 border-amber-500/40 bg-amber-950/30",
    advanced: "text-red-400 border-red-500/40 bg-red-950/30",
    easy: "text-emerald-400 bg-emerald-950/40 border border-emerald-800/40",
    medium: "text-amber-400 bg-amber-950/40 border border-amber-800/40",
    hard: "text-red-400 bg-red-950/40 border border-red-800/40",
  };

  return (
    <div className="min-h-screen bg-background text-zinc-100 pb-24">
      {/* Top Banner Navigation */}
      <div className="border-b border-zinc-800/80 bg-zinc-950/60 px-4 sm:px-6 py-4">
        <div className="max-w-5xl mx-auto flex items-center justify-between">
          <Link
            href="/study-plans"
            className="inline-flex items-center gap-1.5 text-xs font-mono text-zinc-400 hover:text-white transition-colors"
          >
            <ChevronLeft className="w-4 h-4" /> All Study Plans
          </Link>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-mono text-zinc-500">Curriculum v{plan.version}</span>
          </div>
        </div>
      </div>

      {/* Hero Section */}
      <div className="border-b border-zinc-800/80 bg-gradient-to-b from-zinc-950 via-zinc-900/30 to-black px-4 sm:px-6 py-12">
        <div className="max-w-5xl mx-auto space-y-6">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`text-xs font-mono uppercase tracking-wider px-2.5 py-0.5 rounded border ${
                difficultyColors[plan.difficulty] || "text-zinc-400 border-zinc-700 bg-zinc-800"
              }`}
            >
              {plan.difficulty}
            </span>
            <div className="flex items-center gap-1 text-xs font-mono text-zinc-400 px-2 py-0.5 rounded bg-zinc-900 border border-zinc-800">
              <Clock className="w-3.5 h-3.5 text-zinc-500" />
              <span>{plan.estimatedDuration || "Self-Paced"}</span>
            </div>
            <div className="flex items-center gap-1 text-xs font-mono text-zinc-400 px-2 py-0.5 rounded bg-zinc-900 border border-zinc-800">
              <Layers className="w-3.5 h-3.5 text-zinc-500" />
              <span>{plan.totalProblems} Problems</span>
            </div>
            {isEnrolled && enrollment?.dailyGoalStreak > 0 && (
              <div className="flex items-center gap-1 text-xs font-mono text-amber-400 px-2 py-0.5 rounded bg-amber-950/40 border border-amber-500/30">
                <Flame className="w-3.5 h-3.5 text-orange-500" />
                <span>{enrollment.dailyGoalStreak} Day Streak</span>
              </div>
            )}
          </div>

          <h1 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
            {plan.title}
          </h1>

          <p className="text-sm sm:text-base text-zinc-300 max-w-3xl leading-relaxed">
            {plan.description}
          </p>

          {/* Topics tags */}
          <div className="flex flex-wrap gap-2 pt-2">
            {plan.topics.map((t) => (
              <span
                key={t}
                className="text-xs font-mono px-2.5 py-1 rounded bg-zinc-900 text-zinc-300 border border-zinc-800"
              >
                {t}
              </span>
            ))}
          </div>

          {/* Success Banner */}
          {actionSuccess && (
            <div className="p-3 rounded-lg bg-emerald-950/40 border border-emerald-500/30 text-emerald-400 text-xs">
              {actionSuccess}
            </div>
          )}

          {/* Enrollment Progress Card */}
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5 space-y-4">
            {isEnrolled ? (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-mono text-zinc-400 uppercase tracking-wider">
                      Your Progress
                    </div>
                    <div className="text-lg font-bold text-white mt-0.5">
                      {solvedCount} of {plan.totalProblems} Problems Completed
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    {nextUnsolvedSlug && (
                      <Link
                        href={`/problems/${nextUnsolvedSlug}`}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-orange-500 hover:bg-orange-600 text-black font-semibold text-xs transition-colors"
                      >
                        <span>Continue Problem</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    )}
                    <button
                      onClick={handleLeavePlan}
                      className="text-xs font-mono text-zinc-500 hover:text-red-400 transition-colors p-2"
                      title="Leave / Archive plan"
                    >
                      <LogOut className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs font-mono text-zinc-400">
                    <span>Curriculum Completion</span>
                    <span className="text-orange-400 font-bold">{progressPercent}%</span>
                  </div>
                  <div className="h-2 w-full bg-zinc-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-orange-500 to-amber-400 transition-all duration-300"
                      style={{ width: `${progressPercent}%` }}
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="text-sm font-semibold text-white">Start this learning path</h3>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Track your daily progress, earn completion milestones, and keep your algorithm practice focused.
                  </p>
                </div>
                <Button
                  onClick={handleEnroll}
                  disabled={isEnrolling}
                  className="bg-orange-500 hover:bg-orange-600 text-black font-semibold text-xs px-6 py-2 shrink-0"
                >
                  {isEnrolling ? "Enrolling..." : "Enroll in Study Plan"}
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Curriculum Sections */}
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-8">
        <div className="space-y-1">
          <h2 className="text-xl font-bold text-white tracking-tight">Curriculum Breakdown</h2>
          <p className="text-xs text-zinc-400">
            Work through each ordered stage. Problems reflect authoritative verdicts from actual submissions.
          </p>
        </div>

        <div className="space-y-6">
          {plan.sections.map((section, idx) => (
            <div
              key={section.id}
              className="rounded-xl border border-zinc-800/80 bg-zinc-950 overflow-hidden shadow-sm"
            >
              {/* Section Header */}
              <div className="bg-zinc-900/60 px-5 py-4 border-b border-zinc-800/80 flex items-center justify-between">
                <div>
                  <div className="text-[10px] font-mono uppercase tracking-wider text-orange-500">
                    Stage {idx + 1}
                  </div>
                  <h3 className="text-base font-bold text-white mt-0.5">{section.title}</h3>
                  {section.description && (
                    <p className="text-xs text-zinc-400 mt-1">{section.description}</p>
                  )}
                </div>
                <div className="text-xs font-mono text-zinc-500">
                  {section.problems.filter((p) => p.isSolved).length}/{section.problems.length} Solved
                </div>
              </div>

              {/* Problem Rows */}
              <div className="divide-y divide-zinc-800/60">
                {section.problems.map((prob) => {
                  const diffBadge = difficultyColors[prob.difficulty] || "text-zinc-400 bg-zinc-800";
                  return (
                    <div
                      key={prob.id}
                      className="flex items-center justify-between px-5 py-3.5 hover:bg-zinc-900/40 transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        {prob.isSolved ? (
                          <span title="Solved">
                            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                          </span>
                        ) : (
                          <span title="Unsolved">
                            <Circle className="w-5 h-5 text-zinc-700 shrink-0" />
                          </span>
                        )}

                        <div>
                          <Link
                            href={`/problems/${prob.slug}`}
                            className="text-sm font-semibold text-zinc-200 hover:text-orange-400 transition-colors"
                          >
                            {prob.title}
                          </Link>
                          <div className="flex flex-wrap items-center gap-1.5 mt-1">
                            <span
                              className={`text-[10px] font-mono uppercase px-1.5 py-0.2 rounded ${diffBadge}`}
                            >
                              {prob.difficulty}
                            </span>
                            {prob.tags.map((t) => (
                              <span
                                key={t}
                                className="text-[10px] font-mono text-zinc-500 bg-zinc-900 px-1.5 py-0.2 rounded"
                              >
                                {t}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>

                      <Link
                        href={`/problems/${prob.slug}`}
                        className={`text-xs font-mono px-3 py-1.5 rounded transition-colors ${
                          prob.isSolved
                            ? "text-emerald-400 bg-emerald-950/30 hover:bg-emerald-950/60"
                            : "text-orange-400 bg-orange-950/30 hover:bg-orange-500 hover:text-black font-semibold"
                        }`}
                      >
                        {prob.isSolved ? "Review" : "Solve"}
                      </Link>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
