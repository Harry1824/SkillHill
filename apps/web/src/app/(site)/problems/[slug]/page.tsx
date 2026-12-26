"use client";

import React, { useEffect, useState, use } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { apiClient } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import { Card, Button, Badge } from "@skillhill/ui";
import { CodeEditor } from "@/components/site/code-editor";
import {
  Play,
  Send,
  ArrowLeft,
  CheckCircle2,
  XCircle,
  Clock,
  Cpu,
  History,
  FileText,
  Loader2,
  Copy,
  Check,
  AlertTriangle,
  Code,
  Terminal,
  Trophy,
  BookOpen,
  RotateCcw,
  Compass,
} from "lucide-react";
import type { ProblemDetailDto, ProgrammingLanguage, SubmissionVerdict } from "@skillhill/contracts";

interface PageProps {
  params: Promise<{ slug: string }>;
}

function ProblemWorkspaceContent({ params }: PageProps) {
  const resolvedParams = use(params);
  const { slug } = resolvedParams;
  const searchParams = useSearchParams();
  const contestId = searchParams.get("contestId");
  const virtualSessionId = searchParams.get("virtualSessionId");
  const isUpsolving = searchParams.get("upsolving") === "true";

  const { user } = useAuth();

  const [problem, setProblem] = useState<ProblemDetailDto | null>(null);
  const [starterTemplates, setStarterTemplates] = useState<Record<string, string>>({});
  const [selectedLanguage, setSelectedLanguage] = useState<ProgrammingLanguage>("python");
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Associated study plans and upsolving context
  const [associatedPlans, setAssociatedPlans] = useState<any[]>([]);
  const [upsolvingStatus, setUpsolvingStatus] = useState<{
    status: "unsolved" | "solved_in_contest" | "solved_after" | "unknown";
    isReviewed?: boolean;
  } | null>(null);
  const [isMarkingReview, setIsMarkingReview] = useState(false);

  // Tab views
  const [activeMobileView, setActiveMobileView] = useState<"statement" | "editor" | "submissions">("editor");
  const [statementTab, setStatementTab] = useState<"statement" | "submissions">("statement");
  const [consoleTab, setConsoleTab] = useState<"verdict" | "customInput">("verdict");
  const [customInput, setCustomInput] = useState("");

  const [submissionsHistory, setSubmissionsHistory] = useState<any[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);


  // Execution states
  const [isRunning, setIsRunning] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [executionResult, setExecutionResult] = useState<{
    verdict: SubmissionVerdict;
    executionTimeMs: number;
    memoryUsedMb: number;
    passedTestCases?: number;
    totalTestCases?: number;
    compilationError?: string;
    testCaseResults?: any[];
  } | null>(null);

  // Load problem details & starter templates
  useEffect(() => {
    apiClient<{ data: ProblemDetailDto; starterTemplates: Record<string, string> }>(`/api/problems/${slug}`)
      .then((res) => {
        const probData = res.data as any;
        setProblem(probData);
        const templates = (res as any).starterTemplates || {};
        setStarterTemplates(templates);

        // Load draft code from localStorage
        const draftKey = `skillhill_draft_${slug}_${selectedLanguage}`;
        const savedDraft = typeof window !== "undefined" ? localStorage.getItem(draftKey) : null;
        if (savedDraft) {
          setCode(savedDraft);
        } else if (templates[selectedLanguage]) {
          setCode(templates[selectedLanguage]);
        } else {
          setCode("# Write your solution below\n");
        }
      })
      .catch((err) => {
        setErrorMsg(err.message || "Failed to load problem statement");
      })
      .finally(() => {
        setLoading(false);
      });
  }, [slug]);

  // Load submissions history for problem
  const loadSubmissionsHistory = () => {
    if (!problem || !user) return;
    setLoadingHistory(true);
    apiClient<any[]>(`/api/submissions/problem/${problem.id}`)
      .then((r) => setSubmissionsHistory(r.data))
      .catch(() => setSubmissionsHistory([]))
      .finally(() => setLoadingHistory(false));
  };

  useEffect(() => {
    if (problem && user) {
      loadSubmissionsHistory();
    }
  }, [problem, user]);

  // Load associated study plans
  useEffect(() => {
    if (problem) {
      apiClient<any[]>(`/api/study-plans/by-problem/${problem.id}`)
        .then((res) => setAssociatedPlans(res.data || []))
        .catch(() => setAssociatedPlans([]));
    }
  }, [problem, user]);

  // Load contest upsolving context if applicable
  const loadUpsolvingStatus = () => {
    if (!problem || !contestId || !user) return;
    apiClient<any>(`/api/contests/${contestId}/upsolving`)
      .then((res) => {
        const summary = res.data;
        const inContest = summary?.solvedInContest?.find((p: any) => p.id === problem.id);
        const inAfter = summary?.solvedAfter?.find((p: any) => p.id === problem.id);
        const inUnsolved = summary?.unsolved?.find((p: any) => p.id === problem.id);
        if (inContest) {
          setUpsolvingStatus({ status: "solved_in_contest" });
        } else if (inAfter) {
          setUpsolvingStatus({ status: "solved_after" });
        } else if (inUnsolved) {
          setUpsolvingStatus({ status: "unsolved", isReviewed: inUnsolved.isReviewed });
        }
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadUpsolvingStatus();
  }, [problem, contestId, user]);

  const handleMarkReviewed = async () => {
    if (!contestId || !problem) return;
    setIsMarkingReview(true);
    try {
      await apiClient(`/api/contests/${contestId}/upsolving/review`, {
        method: "POST",
        body: JSON.stringify({ problemId: problem.id, isReviewed: true }),
      });
      setUpsolvingStatus((prev: any) => ({ ...prev, isReviewed: true }));
    } catch (err: any) {
      alert(err.message || "Failed to mark problem as reviewed");
    } finally {
      setIsMarkingReview(false);
    }
  };

  const handleLanguageChange = (lang: ProgrammingLanguage) => {
    setSelectedLanguage(lang);
    const draftKey = `skillhill_draft_${slug}_${lang}`;
    const saved = typeof window !== "undefined" ? localStorage.getItem(draftKey) : null;
    if (saved) {
      setCode(saved);
    } else if (starterTemplates[lang]) {
      setCode(starterTemplates[lang]);
    } else {
      setCode("");
    }
  };

  const handleCodeChange = (newCode: string) => {
    setCode(newCode);
    if (typeof window !== "undefined") {
      localStorage.setItem(`skillhill_draft_${slug}_${selectedLanguage}`, newCode);
    }
  };

  const handleResetCode = () => {
    const template = starterTemplates[selectedLanguage] || "";
    setCode(template);
    if (typeof window !== "undefined") {
      localStorage.removeItem(`skillhill_draft_${slug}_${selectedLanguage}`);
    }
  };

  const handleCopyInput = (input: string, index: number) => {
    navigator.clipboard.writeText(input);
    setCopiedIndex(index);
    setTimeout(() => setCopiedIndex(null), 1500);
  };

  const handleRun = async () => {
    if (!problem) return;
    if (!user) {
      alert("Please sign in to test and execute your solution.");
      return;
    }

    setIsRunning(true);
    setExecutionResult(null);
    setConsoleTab("verdict");

    if (process.env.NEXT_PUBLIC_CODE_EXECUTION_ENABLED === "false") {
      setIsRunning(false);
      setExecutionResult({
        verdict: "system_error",
        executionTimeMs: 0,
        memoryUsedMb: 0,
        compilationError:
          "Live code execution is unavailable on this demo deployment. Sandboxed code execution requires deploying the background judge worker service.",
      });
      return;
    }

    try {
      const res = await apiClient<{ data: any }>("/api/submissions/run", {
        method: "POST",
        body: JSON.stringify({
          problemId: problem.id,
          language: selectedLanguage,
          code,
          customInput: customInput.trim() ? customInput : undefined,
        }),
      });
      setExecutionResult(res.data as any);
    } catch (err: any) {
      setExecutionResult({
        verdict: "runtime_error",
        executionTimeMs: 0,
        memoryUsedMb: 0,
        compilationError: err.message || "Failed to execute sample run.",
      });
    } finally {
      setIsRunning(false);
    }
  };

  const handleSubmit = async () => {
    if (!problem) return;
    if (!user) {
      alert("Please sign in to submit your solution for evaluation.");
      return;
    }

    if (process.env.NEXT_PUBLIC_CODE_EXECUTION_ENABLED === "false") {
      setConsoleTab("verdict");
      setExecutionResult({
        verdict: "system_error",
        executionTimeMs: 0,
        memoryUsedMb: 0,
        compilationError:
          "Live judging is unavailable on this demo deployment. Evaluating submissions requires deploying the background judge worker daemon.",
      });
      return;
    }

    setIsSubmitting(true);
    setConsoleTab("verdict");
    setExecutionResult({
      verdict: "queued",
      executionTimeMs: 0,
      memoryUsedMb: 0,
      passedTestCases: 0,
      totalTestCases: 0,
    });

    try {
      let submissionId: string;
      if (virtualSessionId) {
        // Isolated virtual contest session submission
        const res = await apiClient<any>(`/api/contests/virtual/sessions/${virtualSessionId}/submit`, {
          method: "POST",
          body: JSON.stringify({
            problemId: problem.id,
            language: selectedLanguage,
            code,
          }),
        });
        submissionId = res.data?.submissionId;
      } else {
        const res = await apiClient<any>("/api/submissions", {
          method: "POST",
          body: JSON.stringify({
            problemId: problem.id,
            contestId: contestId || undefined,
            language: selectedLanguage,
            code,
          }),
        });
        submissionId = res.data?.id;
      }

      if (!submissionId) {
        throw new Error("No submission ID returned from server");
      }

      // Authoritative polling loop with backoff
      let attempts = 0;
      const maxAttempts = 35;
      let completed = false;

      while (attempts < maxAttempts && !completed) {
        await new Promise((resolve) => setTimeout(resolve, 800));
        attempts++;

        try {
          const pollRes = await apiClient<any>(`/api/submissions/${submissionId}`);
          const subData = pollRes.data;

          if (subData) {
            setExecutionResult(subData);
            if (subData.verdict !== "queued" && subData.verdict !== "running") {
              completed = true;
              loadSubmissionsHistory();
              if (contestId && isUpsolving) {
                loadUpsolvingStatus();
              }
              // Refresh associated plans solved status
              apiClient<any[]>(`/api/study-plans/by-problem/${problem.id}`)
                .then((r) => setAssociatedPlans(r.data || []))
                .catch(() => {});
              break;
            }
          }
        } catch (pollErr: any) {
          if (attempts >= maxAttempts) throw pollErr;
        }
      }

      if (!completed) {
        setExecutionResult((prev) => ({
          verdict: prev?.verdict || "queued",
          executionTimeMs: 0,
          memoryUsedMb: 0,
          compilationError:
            "Live judging is unavailable: The submission remains queued because no judge worker daemon is currently active to evaluate the solution.",
        }));
      }
    } catch (err: any) {
      setExecutionResult({
        verdict: "system_error",
        executionTimeMs: 0,
        memoryUsedMb: 0,
        compilationError: err.message || "Failed to submit solution",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-orange-500 border-t-transparent" />
        <p className="text-xs font-mono text-zinc-500">Loading workspace &amp; problem...</p>
      </div>
    );
  }

  if (errorMsg || !problem) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16 text-center">
        <h2 className="text-xl font-bold text-white mb-2">Problem Not Found</h2>
        <p className="text-xs text-zinc-400 mb-6">{errorMsg || "The requested problem does not exist."}</p>
        <Link href="/problems">
          <Button variant="primary" size="sm">Return to Practice Library</Button>
        </Link>
      </div>
    );
  }

  const isEasy = problem.difficulty === "easy";
  const isMedium = problem.difficulty === "medium";

  return (
    <div className="mx-auto max-w-7xl px-3 sm:px-6 py-4 sm:py-6">
      {/* Context Banner (Virtual Contest / Upsolving / Live Contest) */}
      {virtualSessionId ? (
        <div className="mb-3 flex items-center justify-between rounded-lg border border-purple-500/40 bg-purple-950/20 px-4 py-2.5 text-xs text-purple-300">
          <div className="flex items-center gap-2">
            <Trophy className="h-4 w-4 text-purple-400" />
            <span>
              <strong>Virtual Contest Active:</strong> Evaluated in your isolated virtual attempt under authoritative timer rules.
            </span>
          </div>
          <Link
            href={`/contests/${contestId}?virtualSessionId=${virtualSessionId}`}
            className="font-semibold underline hover:text-white"
          >
            Back to Contest Session
          </Link>
        </div>
      ) : isUpsolving ? (
        <div className="mb-3 flex items-center justify-between rounded-lg border border-cyan-500/40 bg-cyan-950/20 px-4 py-2.5 text-xs text-cyan-300">
          <div className="flex items-center gap-2">
            <RotateCcw className="h-4 w-4 text-cyan-400" />
            <span>
              <strong>Contest Upsolving Mode:</strong> Practice without timer pressure. Accepted solutions count towards your upsolving review.
            </span>
          </div>
          <Link href={`/contests/${contestId}`} className="font-semibold underline hover:text-white">
            Return to Review Hub
          </Link>
        </div>
      ) : contestId ? (
        <div className="mb-3 flex items-center justify-between rounded-lg border border-orange-500/40 bg-orange-950/20 px-4 py-2 text-xs text-orange-300">
          <div className="flex items-center gap-2">
            <Trophy className="h-4 w-4 text-orange-400" />
            <span>Participating in tournament contest workspace</span>
          </div>
          <Link href={`/contests/${contestId}`} className="font-semibold underline hover:text-white">
            View Contest &amp; Leaderboard
          </Link>
        </div>
      ) : null}

      {process.env.NEXT_PUBLIC_CODE_EXECUTION_ENABLED === "false" && (
        <div className="mb-4 flex items-start gap-3 rounded-lg border border-amber-500/30 bg-amber-950/20 p-3 text-xs text-amber-200">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
          <div>
            <span className="font-semibold text-amber-300">Live Code Judging Unavailable: </span>
            <span className="text-zinc-300">
              Sandboxed code execution is disabled on this free demo deployment because the judge worker daemon is not deployed. The code editor and language syntax tooling are available for demonstration.
            </span>
          </div>
        </div>
      )}

      {/* Top Header Bar */}
      <div className="mb-4 flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-zinc-800 pb-3">
        {/* Left: Back & Title */}
        <div className="flex items-center gap-2.5 flex-wrap">
          <Link href={contestId ? `/contests/${contestId}` : "/problems"}>
            <Button variant="ghost" size="sm" className="h-8 gap-1 text-xs text-zinc-400 hover:text-white px-2">
              <ArrowLeft className="h-4 w-4" />
              <span>{contestId ? "Contest" : "Problems"}</span>
            </Button>
          </Link>
          <div className="h-4 w-px bg-zinc-800 hidden sm:block" />
          <h1 className="text-base sm:text-lg font-bold text-white tracking-tight">{problem.title}</h1>
          <Badge
            variant={isEasy ? "success" : isMedium ? "warning" : "danger"}
            className="text-[10px] uppercase font-bold"
          >
            {problem.difficulty}
          </Badge>
          <div className="hidden lg:flex items-center gap-3 text-[11px] font-mono text-zinc-500 ml-2">
            <span>Limit: {problem.timeLimitMs / 1000}s</span>
            <span>Memory: {problem.memoryLimitMb}MB</span>
          </div>
        </div>

        {/* Right: Controls (Language + Run + Submit) */}
        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto justify-between md:justify-end">
          <select
            value={selectedLanguage}
            onChange={(e) => handleLanguageChange(e.target.value as ProgrammingLanguage)}
            className="rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs font-mono text-zinc-200 focus:border-orange-500 focus:outline-none"
            aria-label="Select Programming Language"
          >
            <option value="python">Python 3 (3.14)</option>
            <option value="javascript">JavaScript (Node 24)</option>
            <option value="typescript">TypeScript (Node 24)</option>
            <option value="java">Java 25 (OpenJDK)</option>
            <option value="cpp" disabled>
              C++ (g++ — Unavailable on host)
            </option>
          </select>

          <Button
            variant="secondary"
            size="sm"
            onClick={handleRun}
            disabled={isRunning || isSubmitting}
            className="gap-1.5 text-xs font-medium h-8"
          >
            {isRunning ? (
              <Loader2 className="h-3.5 w-3.5 text-emerald-400 animate-spin" />
            ) : (
              <Play className="h-3.5 w-3.5 text-emerald-400 fill-emerald-400" />
            )}
            <span>{isRunning ? "Running..." : "Run Code"}</span>
          </Button>

          <Button
            variant="primary"
            size="sm"
            onClick={handleSubmit}
            disabled={isRunning || isSubmitting}
            className="gap-1.5 text-xs font-semibold h-8"
          >
            {isSubmitting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Send className="h-3.5 w-3.5" />
            )}
            <span>{isSubmitting ? "Evaluating..." : "Submit"}</span>
          </Button>
        </div>
      </div>

      {/* Mobile Navigation Switcher (Statement / Editor / Submissions) */}
      <div className="flex lg:hidden items-center border-b border-zinc-800 pb-2 mb-3 gap-2">
        {(["statement", "editor", "submissions"] as const).map((view) => (
          <button
            key={view}
            type="button"
            onClick={() => setActiveMobileView(view)}
            className={`flex-1 py-1.5 text-xs font-semibold capitalize rounded-md transition-colors ${
              activeMobileView === view
                ? "bg-zinc-800 text-orange-400 font-bold"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            {view} {view === "submissions" && `(${submissionsHistory.length})`}
          </button>
        ))}
      </div>

      {/* Main Split Grid: Left (Problem / Submissions) & Right (Editor & Console) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 items-start">
        {/* Left Column: Problem Statement or Submissions */}
        <div className={`space-y-4 ${activeMobileView === "editor" ? "hidden lg:block" : ""}`}>
          <div className="hidden lg:flex gap-3 border-b border-zinc-800 pb-2">
            <button
              type="button"
              onClick={() => setStatementTab("statement")}
              className={`flex items-center gap-1.5 text-xs font-semibold pb-1.5 transition-colors border-b-2 ${
                statementTab === "statement"
                  ? "text-orange-400 border-orange-500"
                  : "text-zinc-400 border-transparent hover:text-zinc-200"
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              <span>Problem Statement</span>
            </button>
            <button
              type="button"
              onClick={() => setStatementTab("submissions")}
              className={`flex items-center gap-1.5 text-xs font-semibold pb-1.5 transition-colors border-b-2 ${
                statementTab === "submissions"
                  ? "text-orange-400 border-orange-500"
                  : "text-zinc-400 border-transparent hover:text-zinc-200"
              }`}
            >
              <History className="h-3.5 w-3.5" />
              <span>My Submissions ({submissionsHistory.length})</span>
            </button>
          </div>

          {(statementTab === "statement" && activeMobileView !== "submissions") || (activeMobileView === "statement") ? (
            <div className="space-y-4">
              {/* Problem Description Card */}
              <Card className="border-zinc-800 bg-zinc-900/60 p-4 sm:p-5">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-xs font-bold text-zinc-300 uppercase tracking-wider font-mono">
                    Problem Specification
                  </h2>
                  <div className="flex flex-wrap gap-1">
                    {problem.tags.map((tag) => (
                      <span key={tag} className="text-[10px] text-zinc-400 bg-zinc-800 px-1.5 py-0.5 rounded font-mono">
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="text-xs text-zinc-300 leading-relaxed whitespace-pre-wrap font-sans">
                  {problem.description}
                </div>

                {problem.inputFormat && (
                  <div className="mt-4 pt-3 border-t border-zinc-800/80">
                    <h3 className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider font-mono">
                      Input Format
                    </h3>
                    <div className="mt-1 text-xs text-zinc-300 font-mono bg-zinc-950 p-2.5 rounded border border-zinc-800/80 whitespace-pre-wrap">
                      {problem.inputFormat}
                    </div>
                  </div>
                )}

                {problem.outputFormat && (
                  <div className="mt-3">
                    <h3 className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider font-mono">
                      Output Format
                    </h3>
                    <div className="mt-1 text-xs text-zinc-300 font-mono bg-zinc-950 p-2.5 rounded border border-zinc-800/80 whitespace-pre-wrap">
                      {problem.outputFormat}
                    </div>
                  </div>
                )}

                {problem.constraints && (
                  <div className="mt-3">
                    <h3 className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider font-mono">
                      Constraints
                    </h3>
                    <div className="mt-1 text-xs text-amber-300/90 font-mono bg-amber-950/20 p-2.5 rounded border border-amber-900/40 whitespace-pre-wrap">
                      {problem.constraints}
                    </div>
                  </div>
                )}
              </Card>

              {/* Sample Test Cases Card */}
              <Card className="border-zinc-800 bg-zinc-900/60 p-4 sm:p-5">
                <h2 className="text-xs font-bold text-zinc-300 uppercase tracking-wider mb-3 font-mono">
                  Sample Test Cases
                </h2>
                <div className="space-y-3">
                  {problem.sampleTestCases.map((tc, idx) => (
                    <div key={idx} className="rounded-lg border border-zinc-800 bg-zinc-950 p-3 text-xs font-mono">
                      <div className="flex items-center justify-between text-zinc-400 mb-2">
                        <span className="font-semibold text-zinc-300">Example {idx + 1}</span>
                        <button
                          type="button"
                          onClick={() => handleCopyInput(tc.input, idx)}
                          className="flex items-center gap-1 text-[11px] text-zinc-400 hover:text-orange-400 transition-colors"
                          title="Copy sample input"
                        >
                          {copiedIndex === idx ? (
                            <Check className="h-3 w-3 text-emerald-400" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          <span>{copiedIndex === idx ? "Copied" : "Copy Input"}</span>
                        </button>
                      </div>

                      <div className="mb-2">
                        <span className="text-[11px] text-zinc-500 font-sans block mb-1">Input:</span>
                        <pre className="text-zinc-200 whitespace-pre-wrap bg-zinc-900/80 p-2 rounded border border-zinc-800/60">
                          {tc.input}
                        </pre>
                      </div>

                      <div>
                        <span className="text-[11px] text-zinc-500 font-sans block mb-1">Expected Output:</span>
                        <pre className="text-emerald-400 whitespace-pre-wrap bg-zinc-900/80 p-2 rounded border border-zinc-800/60">
                          {tc.expectedOutput}
                        </pre>
                      </div>

                      {tc.explanation && (
                        <div className="mt-2 text-[11px] text-zinc-400 font-sans border-t border-zinc-800/60 pt-1.5">
                          <span className="font-semibold text-zinc-300">Explanation: </span>
                          {tc.explanation}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </Card>

              {/* Contest Upsolving Status Card */}
              {contestId && upsolvingStatus && (
                <Card className="border-zinc-800 bg-zinc-900/60 p-4 sm:p-5">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <RotateCcw className="h-4 w-4 text-orange-400" />
                      <h2 className="text-xs font-bold text-zinc-300 uppercase tracking-wider font-mono">
                        Contest Upsolving Review
                      </h2>
                    </div>
                    {upsolvingStatus.status === "solved_in_contest" && (
                      <Badge variant="success" className="text-[10px]">Solved In Contest</Badge>
                    )}
                    {upsolvingStatus.status === "solved_after" && (
                      <Badge variant="info" className="text-[10px]">Solved After Contest</Badge>
                    )}
                    {upsolvingStatus.status === "unsolved" && (
                      <Badge variant="danger" className="text-[10px]">Unsolved</Badge>
                    )}
                  </div>
                  <p className="text-xs text-zinc-400 mb-3">
                    {upsolvingStatus.status === "solved_in_contest"
                      ? "You successfully solved this problem during the contest session."
                      : upsolvingStatus.status === "solved_after"
                      ? "You solved this problem after the contest. Review complete!"
                      : "This problem remains on your upsolving list. Solve it or mark it reviewed."}
                  </p>
                  {upsolvingStatus.status === "unsolved" && (
                    <div className="flex items-center justify-between pt-2 border-t border-zinc-800/80">
                      <span className="text-[11px] text-zinc-500 font-mono">
                        {upsolvingStatus.isReviewed ? "✓ Marked as reviewed" : "Review pending"}
                      </span>
                      {!upsolvingStatus.isReviewed && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={handleMarkReviewed}
                          disabled={isMarkingReview}
                          className="h-7 text-xs"
                        >
                          {isMarkingReview ? "Saving..." : "Mark as Reviewed"}
                        </Button>
                      )}
                    </div>
                  )}
                </Card>
              )}

              {/* Study Plans Featuring This Problem Card */}
              {associatedPlans.length > 0 && (
                <Card className="border-zinc-800 bg-zinc-900/60 p-4 sm:p-5">
                  <div className="flex items-center gap-2 mb-3">
                    <BookOpen className="h-4 w-4 text-orange-400" />
                    <h2 className="text-xs font-bold text-zinc-300 uppercase tracking-wider font-mono">
                      Part of Study Plans
                    </h2>
                  </div>
                  <div className="space-y-2">
                    {associatedPlans.map((sp) => (
                      <div
                        key={sp.id}
                        className="flex items-center justify-between p-2.5 rounded-lg bg-zinc-950 border border-zinc-800/80"
                      >
                        <div>
                          <Link
                            href={`/study-plans/${sp.slug}`}
                            className="text-xs font-semibold text-zinc-200 hover:text-orange-400 transition-colors"
                          >
                            {sp.title}
                          </Link>
                          <div className="flex items-center gap-2 mt-0.5">
                            <Badge variant="outline" className="text-[9px] uppercase">
                              {sp.difficulty}
                            </Badge>
                            {sp.isEnrolled && (
                              <span className="text-[10px] text-orange-400 font-mono font-medium">Enrolled</span>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          {sp.isSolved ? (
                            <Badge variant="success" className="text-[10px] gap-1">
                              <CheckCircle2 className="h-3 w-3" /> Solved
                            </Badge>
                          ) : sp.isEnrolled ? (
                            <Badge variant="warning" className="text-[10px]">
                              In Progress
                            </Badge>
                          ) : (
                            <Link href={`/study-plans/${sp.slug}`}>
                              <Button variant="ghost" size="sm" className="h-7 text-[11px] text-zinc-400 hover:text-white">
                                View Plan
                              </Button>
                            </Link>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </Card>
              )}
            </div>

          ) : (
            /* Submissions History Tab */
            <Card className="border-zinc-800 bg-zinc-900/60 p-4 sm:p-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-xs font-bold text-zinc-300 uppercase tracking-wider font-mono">
                  Your Submissions History
                </h2>
                <Button variant="ghost" size="sm" onClick={loadSubmissionsHistory} className="text-xs h-7">
                  Refresh
                </Button>
              </div>

              {!user ? (
                <div className="py-12 text-center text-xs text-zinc-400">
                  <p className="mb-3">Sign in to view your persisted submission record for this problem.</p>
                  <Link href={`/login?from=/problems/${slug}`}>
                    <Button variant="outline" size="sm">Sign In</Button>
                  </Link>
                </div>
              ) : loadingHistory ? (
                <div className="py-12 text-center text-xs text-zinc-500 font-mono">
                  Loading previous submissions...
                </div>
              ) : submissionsHistory.length > 0 ? (
                <div className="divide-y divide-zinc-800">
                  {submissionsHistory.map((sub) => {
                    const isAccepted = sub.verdict === "accepted";
                    return (
                      <div key={sub.id} className="py-3 flex items-center justify-between text-xs font-mono">
                        <div className="flex items-center gap-2">
                          <Badge
                            variant={isAccepted ? "success" : "danger"}
                            className="text-[10px] uppercase font-bold"
                          >
                            {sub.verdict.replace(/_/g, " ")}
                          </Badge>
                          <span className="text-zinc-400 uppercase text-[11px]">{sub.language}</span>
                        </div>
                        <div className="flex items-center gap-3 text-zinc-400 text-[11px]">
                          <span>{sub.passedTestCases}/{sub.totalTestCases} Tests</span>
                          <span>{sub.executionTimeMs} ms</span>
                          <span className="text-zinc-500">{new Date(sub.createdAt).toLocaleTimeString()}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="py-12 text-center text-xs text-zinc-500 font-mono">
                  You have not submitted a solution for this problem yet.
                </div>
              )}
            </Card>
          )}
        </div>

        {/* Right Column: Code Editor & Execution Results */}
        <div className={`space-y-4 ${activeMobileView === "statement" ? "hidden lg:block" : ""}`}>
          {/* Main Editor */}
          <div className="h-[480px]">
            <CodeEditor
              value={code}
              onChange={handleCodeChange}
              language={selectedLanguage}
              onReset={handleResetCode}
              hasDraft={typeof window !== "undefined" && !!localStorage.getItem(`skillhill_draft_${slug}_${selectedLanguage}`)}
            />
          </div>

          {/* Console / Verdict Area */}
          <Card className="border-zinc-800 bg-zinc-900/80 p-4">
            {/* Console Tabs */}
            <div className="flex items-center justify-between border-b border-zinc-800 pb-2 mb-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConsoleTab("verdict")}
                  className={`flex items-center gap-1.5 text-xs font-semibold pb-1 border-b-2 transition-colors ${
                    consoleTab === "verdict"
                      ? "text-orange-400 border-orange-500"
                      : "text-zinc-400 border-transparent hover:text-zinc-200"
                  }`}
                >
                  <Terminal className="h-3.5 w-3.5" />
                  <span>Execution Output</span>
                </button>
                <button
                  type="button"
                  onClick={() => setConsoleTab("customInput")}
                  className={`flex items-center gap-1.5 text-xs font-semibold pb-1 border-b-2 transition-colors ${
                    consoleTab === "customInput"
                      ? "text-orange-400 border-orange-500"
                      : "text-zinc-400 border-transparent hover:text-zinc-200"
                  }`}
                >
                  <Code className="h-3.5 w-3.5" />
                  <span>Custom Input</span>
                </button>
              </div>

              {executionResult && (
                <div className="text-[11px] font-mono text-zinc-400 flex items-center gap-3">
                  <span className="flex items-center gap-1">
                    <Clock className="h-3 w-3 text-zinc-500" />
                    {executionResult.executionTimeMs} ms
                  </span>
                  <span className="flex items-center gap-1">
                    <Cpu className="h-3 w-3 text-zinc-500" />
                    {executionResult.memoryUsedMb} MB
                  </span>
                </div>
              )}
            </div>

            {/* Custom Input Tab Content */}
            {consoleTab === "customInput" ? (
              <div>
                <label className="block text-[11px] text-zinc-400 mb-1.5 font-mono">
                  Custom stdin for "Run Code" execution:
                </label>
                <textarea
                  value={customInput}
                  onChange={(e) => setCustomInput(e.target.value)}
                  placeholder="Enter test inputs here (e.g. array elements, strings)..."
                  className="w-full h-28 rounded-lg bg-zinc-950 border border-zinc-800 p-2.5 font-mono text-xs text-zinc-100 focus:outline-none focus:border-orange-500"
                  spellCheck={false}
                />
              </div>
            ) : executionResult ? (
              <div className="animate-pop-in">
                {/* Verdict Headline */}
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    {executionResult.verdict === "queued" || executionResult.verdict === "running" ? (
                      <Loader2 className="h-4 w-4 text-amber-400 animate-spin" />
                    ) : executionResult.verdict === "accepted" ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    ) : (
                      <XCircle className="h-4 w-4 text-red-400" />
                    )}
                    <span
                      className={`font-bold text-xs uppercase tracking-wide ${
                        executionResult.verdict === "queued" || executionResult.verdict === "running"
                          ? "text-amber-400"
                          : executionResult.verdict === "accepted"
                          ? "text-emerald-400"
                          : "text-red-400"
                      }`}
                    >
                      {executionResult.verdict === "queued"
                        ? "Queued for Sandbox Judging..."
                        : executionResult.verdict === "running"
                        ? "Executing in Sandboxed Runner..."
                        : executionResult.verdict.replace(/_/g, " ")}
                    </span>
                  </div>

                  {executionResult.totalTestCases !== undefined && executionResult.totalTestCases > 0 && (
                    <span className="text-xs font-mono text-zinc-300 font-semibold">
                      {executionResult.passedTestCases || 0} / {executionResult.totalTestCases} Tests Passed
                    </span>
                  )}
                </div>

                {/* Compilation Error Details */}
                {executionResult.compilationError && (
                  <div className="rounded-lg bg-red-950/40 border border-red-800/50 p-3 text-xs text-red-300 font-mono whitespace-pre-wrap leading-relaxed">
                    <div className="flex items-center gap-1.5 text-red-400 font-semibold mb-1">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      <span>Diagnostics Traceback</span>
                    </div>
                    {executionResult.compilationError}
                  </div>
                )}

                {/* Test Cases Results Breakdown */}
                {executionResult.testCaseResults && executionResult.testCaseResults.length > 0 && (
                  <div className="mt-3 space-y-2">
                    {executionResult.testCaseResults.map((tc: any, i: number) => (
                      <div
                        key={i}
                        className="rounded border border-zinc-800 bg-zinc-950 p-2.5 text-xs font-mono space-y-1.5"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-zinc-300 font-semibold">
                            Test Case {tc.testCaseIndex || i + 1}
                          </span>
                          <span className={tc.passed ? "text-emerald-400 font-bold" : "text-red-400 font-bold"}>
                            {tc.passed ? "PASSED" : "FAILED"}
                          </span>
                        </div>

                        {tc.isSample && tc.actualOutput !== undefined && (
                          <div className="grid grid-cols-2 gap-2 text-[11px] pt-1">
                            <div>
                              <span className="text-zinc-500 font-sans block">Your Output:</span>
                              <pre className="text-zinc-300 bg-zinc-900/80 p-1.5 rounded truncate">
                                {tc.actualOutput || "<empty>"}
                              </pre>
                            </div>
                            <div>
                              <span className="text-zinc-500 font-sans block">Expected Output:</span>
                              <pre className="text-emerald-400 bg-zinc-900/80 p-1.5 rounded truncate">
                                {tc.expectedOutput || "<empty>"}
                              </pre>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="py-8 text-center text-xs text-zinc-500 font-mono">
                Click "Run Code" to test sample cases or "Submit" for full judge evaluation.
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

export default function ProblemWorkspacePage(props: PageProps) {
  return (
    <React.Suspense
      fallback={
        <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-orange-500 border-t-transparent" />
          <p className="text-xs font-mono text-zinc-500">Initializing problem workspace...</p>
        </div>
      }
    >
      <ProblemWorkspaceContent {...props} />
    </React.Suspense>
  );
}
