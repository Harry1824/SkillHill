"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { apiClient } from "@/lib/api-client";
import { Card, CardHeader, CardTitle, CardDescription, CardContent, Button, Badge, StatCard, UserAvatar } from "@skillhill/ui";
import {
  Trophy,
  Code2,
  Wallet,
  ArrowRight,
  ShieldCheck,
  Clock,
  CheckCircle2,
  History,
  Keyboard,
  BookOpen,
  Flame,
  Award,
  Play,
  RotateCcw,
} from "lucide-react";
import type {
  ProblemSummaryDto,
  ContestSummaryDto,
  UserStatsDto,
  RecentSubmissionDto,
  UserRatingProfileDto,
  StudyPlanEnrollmentDto,
  VirtualContestSummaryDto,
} from "@skillhill/contracts";
import { DIVISION_THRESHOLDS } from "@skillhill/contracts";

export default function DashboardPage() {
  const router = useRouter();
  const { user, isLoading: authLoading } = useAuth();
  const [contests, setContests] = useState<ContestSummaryDto[]>([]);
  const [problems, setProblems] = useState<ProblemSummaryDto[]>([]);
  const [userStats, setUserStats] = useState<UserStatsDto>({
    totalSubmissions: 0,
    acceptedSubmissions: 0,
    solvedCount: 0,
    acceptanceRate: 0,
    difficultyBreakdown: { easy: 0, medium: 0, hard: 0 },
  });
  const [recentSubmissions, setRecentSubmissions] = useState<RecentSubmissionDto[]>([]);
  const [ratingProfile, setRatingProfile] = useState<UserRatingProfileDto | null>(null);
  const [enrolledPlans, setEnrolledPlans] = useState<StudyPlanEnrollmentDto[]>([]);
  const [virtualContests, setVirtualContests] = useState<VirtualContestSummaryDto[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!authLoading && !user) {
      router.push("/login");
      return;
    }

    if (user) {
      Promise.all([
        apiClient<ContestSummaryDto[]>("/api/contests?limit=3")
          .then((res) => setContests(res.data))
          .catch(() => []),
        apiClient<ProblemSummaryDto[]>("/api/problems?limit=4")
          .then((res) => setProblems(res.data))
          .catch(() => []),
        apiClient<UserStatsDto>("/api/submissions/user/stats")
          .then((res) => setUserStats(res.data))
          .catch(() => null),
        apiClient<RecentSubmissionDto[]>("/api/submissions/user/recent?limit=5")
          .then((res) => setRecentSubmissions(res.data))
          .catch(() => []),
        apiClient<UserRatingProfileDto>("/api/rating/user/me")
          .then((res) => {
            if (res.success) setRatingProfile(res.data);
          })
          .catch(() => null),
        apiClient<StudyPlanEnrollmentDto[]>("/api/study-plans/user/my")
          .then((res) => {
            if (res.success && Array.isArray(res.data)) setEnrolledPlans(res.data);
          })
          .catch(() => []),
        apiClient<VirtualContestSummaryDto[]>("/api/contests/virtual/eligible")
          .then((res) => {
            if (res.success && Array.isArray(res.data)) setVirtualContests(res.data);
          })
          .catch(() => []),
      ]).finally(() => setLoading(false));
    }
  }, [user, authLoading, router]);

  if (authLoading || (loading && user)) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 bg-background">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-orange-500 border-t-transparent" />
        <p className="text-xs font-mono text-zinc-500">Loading your player dashboard...</p>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  const activePlan = enrolledPlans.find((p) => p.status === "active") || enrolledPlans[0];
  const activeVirtual = virtualContests.find((c) => c.userActiveSessionId);
  const currentRating = ratingProfile?.currentRating ?? user.competitiveRating ?? 1200;
  const currentDivision = ratingProfile?.division ?? user.division ?? "Intermediate";
  const divInfo = (DIVISION_THRESHOLDS as any)[currentDivision] || { color: "text-zinc-400 border-zinc-700 bg-zinc-800" };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 min-h-screen bg-background text-zinc-100">
      {/* Welcome Header */}
      <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5">
          <Link href="/profile">
            <UserAvatar
              src={user.avatarUrl}
              name={user.firstName || user.username}
              size="lg"
              className="h-12 w-12 border-orange-500/40 bg-zinc-900 shadow-md ring-2 ring-orange-500/20 hover:ring-orange-500/50 transition-all cursor-pointer"
            />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight text-white">
                Welcome back, {user.firstName || user.username}!
              </h1>
              <Badge variant="success" className="text-xs">
                {(user.accountStatus || "active").toUpperCase()}
              </Badge>
            </div>
            <p className="mt-1 text-xs text-zinc-400 font-mono">
              @{user.username} · Joined SkillHill arena
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link href="/study-plans">
            <Button variant="outline" size="sm" className="gap-1.5 font-semibold border-zinc-700 text-zinc-300 hover:text-white">
              <BookOpen className="h-4 w-4 text-orange-400" />
              <span>Study Plans</span>
            </Button>
          </Link>
          <Link href="/typing-test">
            <Button variant="outline" size="sm" className="gap-1.5 font-semibold border-orange-500/30 text-orange-400 hover:bg-orange-500/10">
              <Keyboard className="h-4 w-4" />
              <span>Typing Rewards</span>
            </Button>
          </Link>
          <Link href="/problems">
            <Button variant="primary" size="sm" className="gap-1.5 font-semibold">
              <Code2 className="h-4 w-4" />
              <span>Practice Arena</span>
            </Button>
          </Link>
          <Link href="/profile">
            <Button variant="outline" size="sm" className="text-zinc-300">
              Profile
            </Button>
          </Link>
        </div>
      </div>

      {/* Competitive Rating Banner Card */}
      <div className="mb-8 rounded-xl border border-zinc-800 bg-gradient-to-r from-zinc-950 via-zinc-900/60 to-zinc-950 p-6 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="p-3.5 rounded-2xl bg-orange-500/10 border border-orange-500/30 text-orange-400 shrink-0">
              <Award className="h-7 w-7" />
            </div>
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="text-xs font-mono uppercase tracking-wider text-zinc-400">Competitive Rating</span>
                <span className={`text-[11px] font-mono px-2 py-0.5 rounded border ${divInfo.color}`}>
                  {currentDivision} Division
                </span>
              </div>
              <div className="flex items-baseline gap-3">
                <span className="text-3xl font-extrabold text-white font-mono tracking-tight">
                  {currentRating}
                </span>
                <span className="text-xs font-mono text-zinc-500">
                  Peak: {ratingProfile?.highestRating ?? currentRating} · {ratingProfile?.ratedContestCount ?? 0} Contests
                </span>
              </div>
              <p className="text-[11px] text-zinc-500 mt-1 max-w-xl">
                Official contest performance calculated via Pairwise Elo. Independent of typing reward points and practice solves.
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
            <Link href="/profile">
              <Button variant="outline" size="sm" className="w-full sm:w-auto text-xs border-zinc-700 text-zinc-300 hover:text-white">
                View Rating History
              </Button>
            </Link>
            <Link href="/contests">
              <Button variant="primary" size="sm" className="w-full sm:w-auto text-xs">
                Browse Rated Contests
              </Button>
            </Link>
          </div>
        </div>
      </div>

      {/* Active Study Plan & Virtual Contest Widgets */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
        {/* Continue Study Plan Widget */}
        <Card className="border-zinc-800 bg-zinc-900/60 p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2 text-xs font-mono text-zinc-400">
                <BookOpen className="w-4 h-4 text-orange-400" />
                <span className="uppercase tracking-wider">Learning Curriculum</span>
              </div>
              {activePlan && activePlan.dailyGoalStreak > 0 && (
                <span className="flex items-center gap-1 text-[11px] font-mono text-amber-400 bg-amber-950/40 border border-amber-500/30 px-2 py-0.5 rounded">
                  <Flame className="w-3 h-3 text-orange-500" />
                  {activePlan.dailyGoalStreak} Day Streak
                </span>
              )}
            </div>

            {activePlan ? (
              <div className="space-y-3">
                <h3 className="text-base font-bold text-white hover:text-orange-400 transition-colors">
                  <Link href={`/study-plans/${activePlan.planSlug}`}>{activePlan.planTitle}</Link>
                </h3>
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs font-mono text-zinc-400">
                    <span>
                      {activePlan.solvedProblemIds.length} of {activePlan.totalProblems} Problems Solved
                    </span>
                    <span className="text-orange-400 font-bold">{activePlan.progressPercent}%</span>
                  </div>
                  <div className="h-1.5 w-full bg-zinc-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-orange-500 to-amber-400 transition-all duration-300"
                      style={{ width: `${activePlan.progressPercent}%` }}
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-2 py-2">
                <h3 className="text-base font-bold text-white">Enroll in a Study Plan</h3>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Structured learning paths from foundational data structures to competitive mastery with real submission tracking.
                </p>
              </div>
            )}
          </div>

          <div className="pt-4 mt-4 border-t border-zinc-800/60">
            <Link href={activePlan ? `/study-plans/${activePlan.planSlug}` : "/study-plans"}>
              <Button variant="secondary" size="sm" className="w-full text-xs font-semibold justify-between">
                <span>{activePlan ? "Continue Study Plan" : "Explore Curricula"}</span>
                <ArrowRight className="w-4 h-4" />
              </Button>
            </Link>
          </div>
        </Card>

        {/* Virtual Contests & Upsolving Widget */}
        <Card className="border-zinc-800 bg-zinc-900/60 p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2 text-xs font-mono text-zinc-400">
                <Trophy className="w-4 h-4 text-amber-400" />
                <span className="uppercase tracking-wider">Virtual Arena &amp; Upsolving</span>
              </div>
              {activeVirtual && (
                <span className="flex items-center gap-1 text-[11px] font-mono text-emerald-400 bg-emerald-950/40 border border-emerald-500/30 px-2 py-0.5 rounded animate-pulse">
                  Session Active
                </span>
              )}
            </div>

            {activeVirtual ? (
              <div className="space-y-2">
                <h3 className="text-base font-bold text-white">{activeVirtual.title}</h3>
                <p className="text-xs text-zinc-400">
                  You have a running timed attempt. Your isolated submission scores will be ranked against the virtual standings pool.
                </p>
              </div>
            ) : (
              <div className="space-y-2 py-2">
                <h3 className="text-base font-bold text-white">Virtual Contests &amp; Missed Problems</h3>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Attempt eligible past competitions under realistic timed conditions, then review and solve missed problems.
                </p>
              </div>
            )}
          </div>

          <div className="pt-4 mt-4 border-t border-zinc-800/60">
            <Link href={activeVirtual ? `/contests/${activeVirtual.id}` : "/contests"}>
              <Button variant="secondary" size="sm" className="w-full text-xs font-semibold justify-between">
                <span>{activeVirtual ? "Resume Virtual Workspace" : "View Eligible Past Contests"}</span>
                <ArrowRight className="w-4 h-4" />
              </Button>
            </Link>
          </div>
        </Card>
      </div>

      {/* Quick Stats Grid with Persisted Stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 mb-8">
        <StatCard
          label="Problems Solved"
          value={userStats.solvedCount.toString()}
          hint={`${userStats.difficultyBreakdown.easy} Easy · ${userStats.difficultyBreakdown.medium} Med · ${userStats.difficultyBreakdown.hard} Hard`}
          icon={<CheckCircle2 className="h-4 w-4 text-emerald-400" />}
        />
        <StatCard
          label="Total Submissions"
          value={userStats.totalSubmissions.toString()}
          hint={`${userStats.acceptanceRate}% Acceptance Rate`}
          icon={<Code2 className="h-4 w-4 text-orange-400" />}
        />
        <StatCard
          label="Active Contests"
          value={contests.length.toString()}
          hint="Tournaments in rotation"
          icon={<Trophy className="h-4 w-4 text-amber-400" />}
        />
        <StatCard
          label="KYC Status"
          value={(user.kycStatus || "unsubmitted").toUpperCase()}
          hint={user.kycStatus === "verified" ? "Identity Verified" : "Review Required"}
          icon={<ShieldCheck className="h-4 w-4 text-sky-400" />}
        />
      </div>

      {/* Ongoing Contests & Practice Problems */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2 mb-8">
        {/* Contests Panel */}
        <Card className="border-zinc-800 bg-zinc-900/60">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div>
              <CardTitle className="text-lg font-bold text-white">Tournaments &amp; Contests</CardTitle>
              <CardDescription className="text-xs text-zinc-400">
                Live and scheduled algorithmic competitions
              </CardDescription>
            </div>
            <Link href="/contests">
              <Button variant="ghost" size="sm" className="gap-1 text-xs text-orange-400">
                <span>View all</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {contests.length === 0 ? (
              <p className="text-xs text-zinc-500 py-6 text-center font-mono">No active contests at this moment.</p>
            ) : (
              contests.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-950/60 p-3.5"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm text-zinc-100">{c.title}</span>
                      <Badge variant={c.status === "live" ? "danger" : "default"} className="text-[10px]">
                        {c.status.toUpperCase()}
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-zinc-400 flex items-center gap-2 font-mono">
                      <Clock className="h-3 w-3 text-zinc-500" />
                      <span>{c.durationMinutes} mins · {c.entryFeePaise === 0 ? "Free entry" : `₹${c.entryFeePaise / 100}`}</span>
                    </p>
                  </div>
                  <Link href={`/contests/${c.id}`}>
                    <Button variant="secondary" size="sm" className="text-xs">
                      Enter
                    </Button>
                  </Link>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Practice Problem Explorer */}
        <Card className="border-zinc-800 bg-zinc-900/60">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div>
              <CardTitle className="text-lg font-bold text-white">Practice Arena</CardTitle>
              <CardDescription className="text-xs text-zinc-400">
                Algorithmic challenges with automated execution
              </CardDescription>
            </div>
            <Link href="/problems">
              <Button variant="ghost" size="sm" className="gap-1 text-xs text-orange-400">
                <span>Browse all</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {problems.length === 0 ? (
              <p className="text-xs text-zinc-500 py-6 text-center font-mono">Problem catalog is being populated.</p>
            ) : (
              problems.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-950/60 p-3.5"
                >
                  <div>
                    <span className="font-semibold text-sm text-zinc-100">{p.title}</span>
                    <div className="mt-1 flex items-center gap-2">
                      <Badge
                        variant={
                          p.difficulty === "easy"
                            ? "success"
                            : p.difficulty === "medium"
                            ? "warning"
                            : "danger"
                        }
                        className="text-[10px]"
                      >
                        {p.difficulty.toUpperCase()}
                      </Badge>
                      <span className="text-[11px] font-mono text-zinc-500">
                        {p.solvedCount} solves
                      </span>
                    </div>
                  </div>
                  <Link href={`/problems/${p.slug}`}>
                    <Button variant="primary" size="sm" className="text-xs">
                      Solve
                    </Button>
                  </Link>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recent Submissions Feed */}
      <Card className="border-zinc-800 bg-zinc-900/60">
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-orange-400" />
            <div>
              <CardTitle className="text-base font-bold text-white">Your Recent Submissions</CardTitle>
              <CardDescription className="text-xs text-zinc-400">
                Authoritative verdict history from sandbox judge runs
              </CardDescription>
            </div>
          </div>
          <Link href="/profile">
            <Button variant="ghost" size="sm" className="text-xs text-zinc-400 hover:text-white">
              View all history
            </Button>
          </Link>
        </CardHeader>
        <CardContent>
          {recentSubmissions.length === 0 ? (
            <div className="py-8 text-center text-xs text-zinc-500 font-mono">
              No submissions recorded yet. Head over to the practice arena to submit your first solution!
            </div>
          ) : (
            <div className="divide-y divide-zinc-800/80">
              {recentSubmissions.map((sub) => {
                const isAccepted = sub.verdict === "accepted";
                return (
                  <div
                    key={sub.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-3"
                  >
                    <div className="flex items-center gap-2.5">
                      <Badge
                        variant={isAccepted ? "success" : "danger"}
                        className="text-[10px] uppercase font-bold shrink-0"
                      >
                        {sub.verdict.replace(/_/g, " ")}
                      </Badge>
                      <Link href={`/problems/${sub.problemSlug}`}>
                        <span className="text-xs font-semibold text-zinc-200 hover:text-orange-400 transition-colors">
                          {sub.problemTitle}
                        </span>
                      </Link>
                    </div>

                    <div className="flex items-center gap-4 text-xs font-mono text-zinc-400 text-[11px]">
                      <span className="uppercase">{sub.language}</span>
                      <span>{sub.passedTestCases}/{sub.totalTestCases} Tests</span>
                      <span>{sub.executionTimeMs} ms</span>
                      <span className="text-zinc-500">{new Date(sub.createdAt).toLocaleDateString()}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
