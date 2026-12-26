"use client";

import React, { useEffect, useState, use } from "react";
import Link from "next/link";
import { apiClient } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import { Card, CardHeader, CardTitle, CardDescription, CardContent, Button, Badge, UserAvatar } from "@skillhill/ui";
import {
  Trophy,
  Clock,
  Users,
  ArrowLeft,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  Code2,
  AlertCircle,
  Play,
  RotateCcw,
  Sparkles,
  BookOpenCheck,
  Flame,
  Check,
} from "lucide-react";
import {
  formatInr,
  type ContestDetailDto,
  type LeaderboardEntryDto,
  type ProblemSummaryDto,
  type VirtualContestSessionDto,
  type UpsolvingSummaryDto,
  type VirtualStandingsEntryDto,
} from "@skillhill/contracts";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default function ContestDetailPage({ params }: PageProps) {
  const resolvedParams = use(params);
  const { id } = resolvedParams;
  const { user } = useAuth();

  const [contest, setContest] = useState<ContestDetailDto | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntryDto[]>([]);
  const [contestProblems, setContestProblems] = useState<ProblemSummaryDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isRegistering, setIsRegistering] = useState(false);
  const [activeTab, setActiveTab] = useState<"problems" | "leaderboard" | "rules" | "upsolving">("problems");

  // Virtual contest state
  const [virtualSession, setVirtualSession] = useState<VirtualContestSessionDto | null>(null);
  const [virtualStandings, setVirtualStandings] = useState<VirtualStandingsEntryDto[]>([]);
  const [standingsMode, setStandingsMode] = useState<"official" | "virtual">("official");
  const [isStartingVirtual, setIsStartingVirtual] = useState(false);
  const [virtualTimeLeft, setVirtualTimeLeft] = useState<{ hours: number; minutes: number; seconds: number } | null>(null);
  const [upsolvingData, setUpsolvingData] = useState<UpsolvingSummaryDto | null>(null);
  const [upsolvingLoading, setUpsolvingLoading] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  // Real official countdown timer
  const [timeLeft, setTimeLeft] = useState<{
    hours: number;
    minutes: number;
    seconds: number;
    label: string;
  } | null>(null);

  const fetchContestData = () => {
    Promise.all([
      apiClient<ContestDetailDto>(`/api/contests/${id}`),
      apiClient<LeaderboardEntryDto[]>(`/api/contests/${id}/leaderboard`),
    ])
      .then(([contestRes, leaderboardRes]) => {
        const c = contestRes.data;
        setContest(c);
        setLeaderboard(leaderboardRes.data);
        setErrorMsg(null);

        // Fetch problems if registered, admin, or contest ended
        if (c.isRegistered || user?.role === "admin" || c.status === "ended" || c.status === "settled") {
          apiClient<ProblemSummaryDto[]>(`/api/contests/${id}/problems`)
            .then((pRes) => setContestProblems(pRes.data))
            .catch(() => setContestProblems([]));
        }

        // Check if past contest has an active virtual session for user
        if (user && (c.status === "ended" || c.status === "settled")) {
          apiClient<any>("/api/contests/virtual/eligible")
            .then((elRes) => {
              const item = (elRes.data || []).find((x: any) => x.id === c.id);
              if (item?.userActiveSessionId) {
                apiClient<VirtualContestSessionDto>(`/api/contests/virtual/sessions/${item.userActiveSessionId}`)
                  .then((vRes) => {
                    setVirtualSession(vRes.data);
                    setStandingsMode("virtual");
                  })
                  .catch(() => {});
              }
            })
            .catch(() => {});
        }
      })
      .catch((err) => {
        setErrorMsg(err.message || "Failed to load contest details");
      })
      .finally(() => {
        setLoading(false);
      });
  };

  useEffect(() => {
    fetchContestData();
  }, [id, user]);

  // Load upsolving summary when upsolving tab is clicked
  useEffect(() => {
    if (activeTab === "upsolving" && user) {
      setUpsolvingLoading(true);
      apiClient<UpsolvingSummaryDto>(`/api/contests/${id}/upsolving`)
        .then((res) => {
          if (res.success) setUpsolvingData(res.data);
        })
        .catch(() => {})
        .finally(() => setUpsolvingLoading(false));
    }
  }, [activeTab, id, user]);

  // Load virtual standings if session exists
  useEffect(() => {
    if (virtualSession?.id && standingsMode === "virtual") {
      apiClient<VirtualStandingsEntryDto[]>(`/api/contests/virtual/sessions/${virtualSession.id}/standings`)
        .then((res) => {
          if (res.success) setVirtualStandings(res.data);
        })
        .catch(() => {});
    }
  }, [virtualSession?.id, standingsMode]);

  // Official countdown timer
  useEffect(() => {
    if (!contest) return;

    const updateTimer = () => {
      const now = new Date().getTime();
      const start = new Date(contest.startTime).getTime();
      const end = new Date(contest.endTime).getTime();

      let target = start;
      let label = "Starts In";

      if (now >= start && now <= end) {
        target = end;
        label = "Ends In";
      } else if (now > end) {
        setTimeLeft(null);
        return;
      }

      const diff = Math.max(0, target - now);
      const hours = Math.floor(diff / (1000 * 60 * 60));
      const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((diff % (1000 * 60)) / 1000);

      setTimeLeft({ hours, minutes, seconds, label });
    };

    updateTimer();
    const timerInterval = setInterval(updateTimer, 1000);
    return () => clearInterval(timerInterval);
  }, [contest]);

  // Virtual countdown timer
  useEffect(() => {
    if (!virtualSession || virtualSession.status !== "running") {
      setVirtualTimeLeft(null);
      return;
    }

    const updateVirtualTimer = () => {
      const now = Date.now();
      const end = new Date(virtualSession.endTime).getTime();
      const diff = Math.max(0, end - now);

      if (diff === 0) {
        setVirtualTimeLeft(null);
        setVirtualSession((prev) => (prev ? { ...prev, status: "completed" } : null));
        return;
      }

      const hours = Math.floor(diff / (1000 * 60 * 60));
      const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((diff % (1000 * 60)) / 1000);
      setVirtualTimeLeft({ hours, minutes, seconds });
    };

    updateVirtualTimer();
    const interval = setInterval(updateVirtualTimer, 1000);
    return () => clearInterval(interval);
  }, [virtualSession]);

  const handleRegister = async () => {
    if (!user) {
      alert("Please sign in to register for competitions.");
      return;
    }
    if (!contest) return;
    setIsRegistering(true);
    try {
      await apiClient(`/api/contests/${contest.id}/register`, { method: "POST" });
      fetchContestData();
    } catch (err: any) {
      alert(err.message || "Failed to register for contest.");
    } finally {
      setIsRegistering(false);
    }
  };

  const handleStartVirtual = async () => {
    if (!user) {
      alert("Please sign in to start a virtual contest attempt.");
      return;
    }
    if (!contest) return;

    setIsStartingVirtual(true);
    setActionNotice(null);
    try {
      const res = await apiClient<VirtualContestSessionDto>(`/api/contests/${contest.id}/virtual/start`, {
        method: "POST",
      });
      if (res.success && res.data) {
        setVirtualSession(res.data);
        setStandingsMode("virtual");
        setActionNotice("Virtual contest session started! The timer is running. Good luck!");
        // Refresh contest problems
        apiClient<ProblemSummaryDto[]>(`/api/contests/${id}/problems`)
          .then((pRes) => setContestProblems(pRes.data))
          .catch(() => {});
      }
    } catch (err: any) {
      alert(err.message || "Failed to start virtual contest");
    } finally {
      setIsStartingVirtual(false);
    }
  };

  const handleFinishVirtual = async () => {
    if (!virtualSession) return;
    if (!confirm("Are you sure you want to finish your virtual contest attempt?")) return;

    try {
      const res = await apiClient<VirtualContestSessionDto>(
        `/api/contests/virtual/sessions/${virtualSession.id}/finish`,
        { method: "POST" }
      );
      if (res.success && res.data) {
        setVirtualSession(res.data);
        setActionNotice("Virtual attempt completed. Check your score and standings below!");
      }
    } catch (err: any) {
      alert(err.message || "Failed to finish session");
    }
  };

  const handleMarkReviewed = async (probId: string) => {
    try {
      await apiClient(`/api/contests/${id}/upsolving/review`, {
        method: "POST",
        body: JSON.stringify({ problemId: probId }),
      });
      // Refresh upsolving
      const res = await apiClient<UpsolvingSummaryDto>(`/api/contests/${id}/upsolving`);
      if (res.success) setUpsolvingData(res.data);
    } catch (err: any) {
      alert(err.message || "Failed to mark problem as reviewed");
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 bg-background">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-orange-500 border-t-transparent" />
        <p className="text-xs font-mono text-zinc-500">Loading tournament arena...</p>
      </div>
    );
  }

  if (errorMsg || !contest) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16 text-center bg-background min-h-screen">
        <h2 className="text-xl font-bold text-white mb-2">Contest Not Found</h2>
        <p className="text-xs text-zinc-400 mb-6">{errorMsg || "The requested tournament does not exist."}</p>
        <Link href="/contests">
          <Button variant="primary" size="sm">Back to Tournaments</Button>
        </Link>
      </div>
    );
  }

  const isEnded = contest.status === "ended" || contest.status === "settled";
  const isVirtualRunning = virtualSession?.status === "running";

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 min-h-screen bg-background text-zinc-100">
      {/* Back button */}
      <div className="mb-6">
        <Link href="/contests">
          <Button variant="ghost" size="sm" className="gap-1.5 text-xs text-zinc-400 hover:text-white">
            <ArrowLeft className="h-4 w-4" />
            <span>All Contests</span>
          </Button>
        </Link>
      </div>

      {/* Action Notification */}
      {actionNotice && (
        <div className="mb-6 p-4 rounded-xl border border-orange-500/40 bg-orange-950/20 text-orange-300 text-xs flex items-center justify-between">
          <span>{actionNotice}</span>
          <button onClick={() => setActionNotice(null)} className="text-zinc-500 hover:text-white text-xs">
            ✕
          </button>
        </div>
      )}

      {/* Virtual Mode Banner if Session Active */}
      {isVirtualRunning && virtualTimeLeft && (
        <div className="mb-8 rounded-xl border border-amber-500/50 bg-gradient-to-r from-amber-950/40 via-zinc-950 to-orange-950/40 p-5 shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-amber-500/40 bg-amber-950/40 text-amber-400 text-[10px] font-mono uppercase tracking-wider">
              <Clock className="w-3 h-3 animate-spin text-amber-400" />
              Virtual Contest Mode Active
            </div>
            <h2 className="text-base font-bold text-white">
              Timed Individual Attempt in Progress
            </h2>
            <p className="text-xs text-zinc-400">
              Score: <strong className="text-orange-400">{virtualSession.score} pts</strong> | Penalty:{" "}
              {virtualSession.penaltyMinutes} min | Solved: {virtualSession.solvedProblemIds?.length || 0}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="rounded-xl border border-amber-500/40 bg-zinc-950 px-4 py-2 text-center">
              <span className="text-[10px] font-mono text-zinc-500 uppercase block">Remaining</span>
              <div className="text-xl font-mono font-bold text-amber-400 tabular-nums">
                {String(virtualTimeLeft.hours).padStart(2, "0")}:{String(virtualTimeLeft.minutes).padStart(2, "0")}:
                {String(virtualTimeLeft.seconds).padStart(2, "0")}
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={handleFinishVirtual}
              className="border-zinc-700 hover:border-red-500 hover:text-red-400 text-xs"
            >
              Finish Attempt
            </Button>
          </div>
        </div>
      )}

      {/* Contest Banner & Header */}
      <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-6 sm:p-8 mb-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <Badge variant={contest.status === "live" ? "danger" : "default"} className="text-xs">
                {contest.status.toUpperCase()}
              </Badge>
              {contest.entryFeePaise === 0 && <Badge variant="info">Free Entry</Badge>}
              {contest.isRated && (
                <Badge variant="orange" className="text-xs">
                  Rated Contest
                </Badge>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white">
              {contest.title}
            </h1>
            <p className="text-xs text-zinc-400 max-w-2xl leading-relaxed">
              {contest.description}
            </p>
          </div>

          {/* Right Action: Official or Virtual Registration */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4 shrink-0">
            {/* Live official countdown */}
            {timeLeft && (
              <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-3 text-center sm:text-left">
                <span className="text-[10px] text-zinc-500 uppercase font-mono block">
                  {timeLeft.label}
                </span>
                <div className="text-lg font-mono font-bold text-orange-400 tabular-nums">
                  {String(timeLeft.hours).padStart(2, "0")}:{String(timeLeft.minutes).padStart(2, "0")}:{String(timeLeft.seconds).padStart(2, "0")}
                </div>
              </div>
            )}

            <div>
              {/* If contest is ended, offer Virtual Participation */}
              {isEnded ? (
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <Button
                    variant="primary"
                    size="md"
                    className="gap-2 font-semibold shadow-lg text-xs"
                    onClick={handleStartVirtual}
                    disabled={isStartingVirtual}
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    <span>{isVirtualRunning ? "Resume Virtual Attempt" : "Start Virtual Contest"}</span>
                  </Button>
                </div>
              ) : contest.isRegistered ? (
                <div className="flex items-center justify-center gap-2 rounded-lg bg-emerald-950/60 border border-emerald-800/60 px-5 py-2.5 text-xs font-semibold text-emerald-300">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  <span>You Are Registered</span>
                </div>
              ) : (
                <Button
                  variant="primary"
                  size="md"
                  className="w-full sm:w-auto gap-2 font-semibold shadow-lg text-sm"
                  onClick={handleRegister}
                  disabled={isRegistering || contest.status === "cancelled"}
                >
                  <span>{isRegistering ? "Securing Seat..." : "Register Now (Free)"}</span>
                  <ArrowRight className="h-4 w-4" />
                </Button>
              )}
            </div>
          </div>
        </div>

        {/* Contest Vitals Bar */}
        <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-4 border-t border-zinc-800/80 pt-6">
          <div className="flex items-center gap-2.5">
            <Clock className="h-4 w-4 text-orange-400" />
            <div>
              <span className="text-[10px] text-zinc-500 uppercase font-mono">Duration</span>
              <p className="text-xs font-semibold text-zinc-200">{contest.durationMinutes} Minutes</p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Trophy className="h-4 w-4 text-emerald-400" />
            <div>
              <span className="text-[10px] text-zinc-500 uppercase font-mono">Prize Pool</span>
              <p className="text-xs font-semibold text-zinc-200">
                {contest.prizePoolPaise > 0 ? formatInr(contest.prizePoolPaise) : "Practice Arena"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Users className="h-4 w-4 text-sky-400" />
            <div>
              <span className="text-[10px] text-zinc-500 uppercase font-mono">Contenders</span>
              <p className="text-xs font-semibold text-zinc-200">{contest.currentParticipants} Registered</p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-4 w-4 text-amber-400" />
            <div>
              <span className="text-[10px] text-zinc-500 uppercase font-mono">Evaluation</span>
              <p className="text-xs font-semibold text-zinc-200">Host Sandbox</p>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs Switcher: Problems / Leaderboard / Upsolving / Rules */}
      <div className="flex flex-wrap items-center gap-2 border-b border-zinc-800 pb-2 mb-6">
        <button
          type="button"
          onClick={() => setActiveTab("problems")}
          className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
            activeTab === "problems"
              ? "bg-zinc-800 text-orange-400 font-bold"
              : "text-zinc-400 hover:text-zinc-200"
          }`}
        >
          <Code2 className="h-3.5 w-3.5" />
          <span>Contest Problems ({contestProblems.length || contest.problemIds?.length || 0})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("leaderboard")}
          className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
            activeTab === "leaderboard"
              ? "bg-zinc-800 text-orange-400 font-bold"
              : "text-zinc-400 hover:text-zinc-200"
          }`}
        >
          <Trophy className="h-3.5 w-3.5" />
          <span>Leaderboard &amp; Standings</span>
        </button>
        {isEnded && (
          <button
            type="button"
            onClick={() => setActiveTab("upsolving")}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
              activeTab === "upsolving"
                ? "bg-zinc-800 text-orange-400 font-bold"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <BookOpenCheck className="h-3.5 w-3.5 text-emerald-400" />
            <span>Upsolving &amp; Review</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => setActiveTab("rules")}
          className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
            activeTab === "rules"
              ? "bg-zinc-800 text-orange-400 font-bold"
              : "text-zinc-400 hover:text-zinc-200"
          }`}
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>Rules &amp; Scoring</span>
        </button>
      </div>

      {/* Tab: Contest Problems */}
      {activeTab === "problems" && (
        <Card className="border-zinc-800 bg-zinc-900/60 overflow-hidden">
          <CardHeader className="pb-3 border-b border-zinc-800">
            <CardTitle className="text-base font-bold text-white">Problem Challenges</CardTitle>
            <CardDescription className="text-xs text-zinc-400">
              {isVirtualRunning
                ? "Virtual contest mode active. Submissions will be timed against your personal virtual clock."
                : isEnded
                ? "This competition has ended. You can practice and upsolve these challenges freely."
                : "Solve algorithmic problems within the contest window to accumulate leaderboard points."}
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {!contest.isRegistered && !isEnded && user?.role !== "admin" ? (
              <div className="p-8 text-center text-xs text-zinc-400 space-y-3">
                <AlertCircle className="h-6 w-6 text-amber-400 mx-auto" />
                <p>Register for this tournament above to unlock contest problem challenges.</p>
                <Button variant="primary" size="sm" onClick={handleRegister}>
                  Register Now
                </Button>
              </div>
            ) : contestProblems.length === 0 ? (
              <div className="p-8 text-center text-xs text-zinc-500 font-mono">
                Problems for this contest will become active when the tournament goes live.
              </div>
            ) : (
              <div className="divide-y divide-zinc-800">
                {contestProblems.map((p, idx) => {
                  const isEasy = p.difficulty === "easy";
                  const isMedium = p.difficulty === "medium";
                  const isVirtualSolved = virtualSession?.solvedProblemIds?.includes(p.id);

                  return (
                    <div
                      key={p.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 hover:bg-zinc-900/90 transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-zinc-500 text-xs font-bold w-6">
                          #{idx + 1}
                        </span>
                        <div>
                          <div className="flex items-center gap-2">
                            <Link href={`/problems/${p.slug}?contestId=${contest.id}`}>
                              <h3 className="text-sm font-semibold text-zinc-100 hover:text-orange-400 transition-colors">
                                {p.title}
                              </h3>
                            </Link>
                            {isVirtualSolved && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-mono text-emerald-400">
                                <CheckCircle2 className="w-3.5 h-3.5" /> Solved
                              </span>
                            )}
                          </div>
                          <div className="mt-1 flex items-center gap-2">
                            <Badge
                              variant={isEasy ? "success" : isMedium ? "warning" : "danger"}
                              className="text-[10px] uppercase font-bold"
                            >
                              {p.difficulty}
                            </Badge>
                            <div className="flex gap-1">
                              {(p.tags || []).slice(0, 3).map((t) => (
                                <span key={t} className="text-[10px] text-zinc-400 bg-zinc-800 px-1.5 py-0.5 rounded font-mono">
                                  {t}
                                </span>
                              ))}
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <Link href={`/problems/${p.slug}?contestId=${contest.id}`}>
                          <Button variant="primary" size="sm" className="gap-1.5 text-xs font-semibold">
                            <Code2 className="h-3.5 w-3.5" />
                            <span>{isVirtualRunning ? "Solve in Virtual Mode" : isEnded ? "Solve Problem" : "Solve in Contest"}</span>
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Button>
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Tab: Leaderboard & Standings */}
      {activeTab === "leaderboard" && (
        <Card className="border-zinc-800 bg-zinc-900/60 overflow-hidden">
          <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-zinc-800 gap-3">
            <div>
              <CardTitle className="text-base font-bold text-white">
                {standingsMode === "virtual" ? "Virtual Participant Standings" : "Official Contest Leaderboard"}
              </CardTitle>
              <CardDescription className="text-xs text-zinc-400">
                {standingsMode === "virtual"
                  ? "Standings among players who completed this past contest under simulated virtual conditions"
                  : "Official rankings from the verified live contest window"}
              </CardDescription>
            </div>

            {/* Toggle between Official and Virtual Standings */}
            {isEnded && (
              <div className="flex items-center gap-1.5 bg-zinc-950 p-1 rounded-lg border border-zinc-800 shrink-0">
                <button
                  onClick={() => setStandingsMode("official")}
                  className={`px-2.5 py-1 rounded text-xs font-mono transition-colors ${
                    standingsMode === "official"
                      ? "bg-zinc-800 text-white font-bold"
                      : "text-zinc-500 hover:text-zinc-300"
                  }`}
                >
                  Official Leaderboard
                </button>
                <button
                  onClick={() => setStandingsMode("virtual")}
                  className={`px-2.5 py-1 rounded text-xs font-mono transition-colors ${
                    standingsMode === "virtual"
                      ? "bg-orange-500 text-black font-bold"
                      : "text-zinc-500 hover:text-zinc-300"
                  }`}
                >
                  Virtual Standings
                </button>
              </div>
            )}
          </CardHeader>
          <CardContent className="p-0">
            {standingsMode === "official" ? (
              leaderboard.length === 0 ? (
                <div className="p-12 text-center text-xs text-zinc-500 font-mono">
                  No accepted official submissions recorded for this contest.
                </div>
              ) : (
                <div className="divide-y divide-zinc-800">
                  <div className="grid grid-cols-12 bg-zinc-950/80 px-4 py-2.5 text-[11px] font-mono text-zinc-500 uppercase">
                    <span className="col-span-2">Rank</span>
                    <span className="col-span-6">Contender</span>
                    <span className="col-span-2 text-center">Solved</span>
                    <span className="col-span-2 text-right">Score</span>
                  </div>
                  {leaderboard.map((entry) => (
                    <div
                      key={entry.userId}
                      className="grid grid-cols-12 items-center px-4 py-3 text-xs hover:bg-zinc-900/80 transition-colors"
                    >
                      <span className="col-span-2 font-mono font-bold text-zinc-300">
                        #{entry.rank}
                      </span>
                      <div className="col-span-6 flex items-center gap-2">
                        <UserAvatar
                          src={entry.avatarUrl}
                          name={entry.username}
                          size="xs"
                          className="h-5 w-5 text-[9px]"
                        />
                        <span className="font-semibold text-zinc-100">{entry.username}</span>
                        {entry.rank === 1 && (
                          <Trophy className="h-3.5 w-3.5 text-amber-400" />
                        )}
                      </div>
                      <span className="col-span-2 text-center font-mono text-emerald-400 font-semibold">
                        {entry.solvedProblemsCount}
                      </span>
                      <span className="col-span-2 text-right font-mono font-bold text-orange-400">
                        {entry.totalScore}
                      </span>
                    </div>
                  ))}
                </div>
              )
            ) : (
              virtualStandings.length === 0 ? (
                <div className="p-12 text-center text-xs text-zinc-500 font-mono space-y-2">
                  <p>No virtual contest sessions recorded yet.</p>
                  <Button variant="outline" size="sm" onClick={handleStartVirtual}>
                    Start First Virtual Attempt
                  </Button>
                </div>
              ) : (
                <div className="divide-y divide-zinc-800">
                  <div className="grid grid-cols-12 bg-zinc-950/80 px-4 py-2.5 text-[11px] font-mono text-zinc-500 uppercase">
                    <span className="col-span-2">Rank</span>
                    <span className="col-span-6">Player</span>
                    <span className="col-span-2 text-center">Solved</span>
                    <span className="col-span-2 text-right">Score</span>
                  </div>
                  {virtualStandings.map((entry) => (
                    <div
                      key={entry.userId}
                      className={`grid grid-cols-12 items-center px-4 py-3 text-xs transition-colors ${
                        entry.isCurrentUser ? "bg-orange-950/20 border-l-2 border-orange-500" : "hover:bg-zinc-900/80"
                      }`}
                    >
                      <span className="col-span-2 font-mono font-bold text-zinc-300">
                        #{entry.rank}
                      </span>
                      <div className="col-span-6 flex items-center gap-2">
                        <span className="font-semibold text-zinc-100">{entry.username}</span>
                        {entry.isCurrentUser && (
                          <span className="text-[10px] font-mono text-orange-400 px-1 rounded bg-orange-950/40">
                            You
                          </span>
                        )}
                        <span className="text-[10px] font-mono text-zinc-500">(Virtual)</span>
                      </div>
                      <span className="col-span-2 text-center font-mono text-emerald-400 font-semibold">
                        {entry.problemsSolved}
                      </span>
                      <span className="col-span-2 text-right font-mono font-bold text-orange-400">
                        {entry.score}
                      </span>
                    </div>
                  ))}
                </div>
              )
            )}
          </CardContent>
        </Card>
      )}

      {/* Tab: Upsolving & Review (Ended Contests) */}
      {activeTab === "upsolving" && (
        <Card className="border-zinc-800 bg-zinc-900/60 overflow-hidden">
          <CardHeader className="pb-3 border-b border-zinc-800">
            <CardTitle className="text-base font-bold text-white flex items-center gap-2">
              <BookOpenCheck className="w-5 h-5 text-emerald-400" />
              Upsolving &amp; Post-Contest Review
            </CardTitle>
            <CardDescription className="text-xs text-zinc-400">
              Work through missed or unsolved problems without timed pressure. Solved statuses update authoritatively from accepted submissions.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-6 space-y-6">
            {upsolvingLoading ? (
              <div className="py-12 text-center text-xs font-mono text-zinc-500">
                Loading upsolving tracker...
              </div>
            ) : !upsolvingData ? (
              <div className="py-12 text-center text-xs font-mono text-zinc-500">
                Please sign in to access personalized upsolving and review tracking.
              </div>
            ) : (
              <div className="space-y-6">
                {/* Stats Bar */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3 rounded-lg bg-zinc-950 border border-zinc-800 text-center">
                    <span className="text-[10px] font-mono text-zinc-500 uppercase block">Total Problems</span>
                    <span className="text-base font-bold text-white">{upsolvingData.totalProblems}</span>
                  </div>
                  <div className="p-3 rounded-lg bg-zinc-950 border border-zinc-800 text-center">
                    <span className="text-[10px] font-mono text-zinc-500 uppercase block">Solved in Contest</span>
                    <span className="text-base font-bold text-emerald-400">
                      {upsolvingData.problems.filter((p) => p.status === "solved_in_contest").length}
                    </span>
                  </div>
                  <div className="p-3 rounded-lg bg-zinc-950 border border-zinc-800 text-center">
                    <span className="text-[10px] font-mono text-zinc-500 uppercase block">Solved Afterwards</span>
                    <span className="text-base font-bold text-sky-400">
                      {upsolvingData.problems.filter((p) => p.status === "solved_after").length}
                    </span>
                  </div>
                  <div className="p-3 rounded-lg bg-zinc-950 border border-zinc-800 text-center">
                    <span className="text-[10px] font-mono text-zinc-500 uppercase block">Still Unsolved</span>
                    <span className="text-base font-bold text-amber-400">{upsolvingData.unsolvedCount}</span>
                  </div>
                </div>

                {/* Problem Upsolving Rows */}
                <div className="divide-y divide-zinc-800 rounded-xl border border-zinc-800 bg-zinc-950 overflow-hidden">
                  {upsolvingData.problems.map((prob) => {
                    const statusConfig = {
                      solved_in_contest: { label: "Solved in Contest", class: "text-emerald-400 bg-emerald-950/40 border-emerald-500/30" },
                      solved_after: { label: "Solved Afterward", class: "text-sky-400 bg-sky-950/40 border-sky-500/30" },
                      reviewed: { label: "Reviewed", class: "text-purple-400 bg-purple-950/40 border-purple-500/30" },
                      unsolved: { label: "Unsolved", class: "text-amber-400 bg-amber-950/40 border-amber-500/30" },
                    }[prob.status];

                    return (
                      <div
                        key={prob.problemId}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 hover:bg-zinc-900/40 transition-colors"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <Link href={`/problems/${prob.slug}`}>
                              <h4 className="text-sm font-semibold text-white hover:text-orange-400 transition-colors">
                                {prob.title}
                              </h4>
                            </Link>
                            <span className={`text-[10px] font-mono px-2 py-0.5 rounded border ${statusConfig.class}`}>
                              {statusConfig.label}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 mt-1">
                            <span className="text-[10px] font-mono uppercase text-zinc-500">{prob.difficulty}</span>
                            {prob.attemptsDuringContest > 0 && (
                              <span className="text-[10px] font-mono text-zinc-500">
                                • {prob.attemptsDuringContest} contest attempts
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          {!prob.isReviewed && prob.status === "unsolved" && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleMarkReviewed(prob.problemId)}
                              className="text-xs border-zinc-700 hover:border-purple-500 text-zinc-300 hover:text-purple-400"
                            >
                              <Check className="w-3.5 h-3.5 mr-1" /> Mark Reviewed
                            </Button>
                          )}
                          <Link href={`/problems/${prob.slug}`}>
                            <Button variant="primary" size="sm" className="text-xs">
                              Solve in Practice
                            </Button>
                          </Link>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Tab: Rules */}
      {activeTab === "rules" && (
        <Card className="border-zinc-800 bg-zinc-900/60 p-6">
          <h2 className="text-sm font-bold text-zinc-200 uppercase tracking-wider mb-4 font-mono">
            Competition Rules &amp; Evaluation Integrity
          </h2>
          <div className="text-xs text-zinc-300 whitespace-pre-wrap leading-relaxed space-y-3 font-sans">
            <p>{contest.rules || "Standard SkillHill competition rules apply."}</p>
            <div className="mt-4 rounded-lg border border-zinc-800 bg-zinc-950/60 p-4 space-y-2 text-xs font-mono text-zinc-400">
              <div className="flex items-center gap-2 text-zinc-200 font-bold">
                <ShieldCheck className="h-4 w-4 text-orange-400" />
                <span>Fair Play &amp; Virtual Isolation:</span>
              </div>
              <ul className="list-disc pl-5 space-y-1 text-zinc-400">
                <li>Virtual contest submissions are evaluated under genuine sandbox conditions but isolated from official standings.</li>
                <li>Virtual participation does not change official competitive ratings or modify another player's rank.</li>
                <li>The server clock determines countdown and session expiration authoritatively.</li>
                <li>Real-money payments and prize cashouts remain disabled on this deployment (PAYMENT_ENABLED=false).</li>
              </ul>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
