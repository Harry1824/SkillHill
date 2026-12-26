"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { apiClient } from "@/lib/api-client";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  Badge,
  Button,
  Input,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@skillhill/ui";
import {
  Terminal,
  Search,
  RefreshCw,
  Eye,
  RotateCcw,
  CheckCircle,
  XCircle,
  AlertTriangle,
  Clock,
  ChevronLeft,
  ChevronRight,
  Code2,
  Copy,
  Check,
} from "lucide-react";

interface TestCaseResult {
  testCaseIndex: number;
  isSample: boolean;
  passed: boolean;
  actualOutput?: string;
  expectedOutput?: string;
  executionTimeMs: number;
  memoryUsedMb: number;
  error?: string;
}

interface SubmissionItem {
  _id: string;
  userId?: { _id: string; username?: string; email?: string; firstName?: string; lastName?: string };
  problemId?: { _id: string; title?: string; slug?: string; difficulty?: string; timeLimitMs?: number; memoryLimitMb?: number };
  contestId?: string;
  language: string;
  code: string;
  verdict: string;
  executionTimeMs: number;
  memoryUsedMb: number;
  passedTestCases: number;
  totalTestCases: number;
  compilationError?: string;
  testCaseResults?: TestCaseResult[];
  createdAt: string;
}

export default function AdminSubmissionsPage() {
  const [submissions, setSubmissions] = useState<SubmissionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [verdictFilter, setVerdictFilter] = useState("all");
  const [languageFilter, setLanguageFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // Inspector Modal State
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [selectedSub, setSelectedSub] = useState<SubmissionItem | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  // Rejudging State
  const [rejudgingId, setRejudgingId] = useState<string | null>(null);

  // Toast
  const [toastMsg, setToastMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const fetchSubmissions = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (verdictFilter !== "all") params.set("verdict", verdictFilter);
      if (languageFilter !== "all") params.set("language", languageFilter);
      params.set("page", page.toString());
      params.set("limit", "20");

      const res = await apiClient<{ data: SubmissionItem[]; pagination: { totalPages: number; total: number } }>(
        `/api/admin/submissions?${params.toString()}`
      );

      const items = (res as any).data || (res as any);
      setSubmissions(Array.isArray(items) ? items : items?.data || []);
      if ((res as any).pagination) {
        setTotalPages((res as any).pagination.totalPages || 1);
        setTotalCount((res as any).pagination.total || 0);
      }
    } catch (err: any) {
      setToastMsg({ type: "error", text: err.message || "Failed to load submissions" });
    } finally {
      setLoading(false);
    }
  }, [verdictFilter, languageFilter, page]);

  useEffect(() => {
    fetchSubmissions();
  }, [fetchSubmissions]);

  const openDetails = async (subId: string) => {
    setDetailLoading(true);
    setDetailModalOpen(true);
    setCopied(false);

    try {
      const res = await apiClient<SubmissionItem>(`/api/admin/submissions/${subId}`);
      setSelectedSub(res.data);
    } catch (err: any) {
      setToastMsg({ type: "error", text: err.message || "Failed to load submission details" });
      setDetailModalOpen(false);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleRejudge = async (subId: string) => {
    setRejudgingId(subId);
    try {
      await apiClient(`/api/admin/submissions/${subId}/rejudge`, {
        method: "POST",
      });
      setToastMsg({
        type: "success",
        text: "Submission reset to QUEUED and re-dispatched to judge worker queue.",
      });

      // Update in local state
      setSubmissions((prev) =>
        prev.map((s) => (s._id === subId ? { ...s, verdict: "queued" } : s))
      );
      if (selectedSub && selectedSub._id === subId) {
        setSelectedSub({ ...selectedSub, verdict: "queued" });
      }
    } catch (err: any) {
      setToastMsg({ type: "error", text: err.message || "Failed to rejudge submission" });
    } finally {
      setRejudgingId(null);
    }
  };

  const copyCodeToClipboard = () => {
    if (!selectedSub?.code) return;
    navigator.clipboard.writeText(selectedSub.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const getVerdictBadge = (verdict: string) => {
    switch (verdict?.toLowerCase()) {
      case "accepted":
        return <Badge variant="success" className="text-[10px]">Accepted</Badge>;
      case "wrong_answer":
        return <Badge variant="danger" className="text-[10px]">Wrong Answer</Badge>;
      case "time_limit_exceeded":
        return <Badge variant="warning" className="text-[10px]">Time Limit Exceeded</Badge>;
      case "memory_limit_exceeded":
        return <Badge variant="warning" className="text-[10px]">Memory Limit Exceeded</Badge>;
      case "runtime_error":
        return <Badge variant="danger" className="text-[10px]">Runtime Error</Badge>;
      case "compilation_error":
        return <Badge variant="danger" className="text-[10px]">Compilation Error</Badge>;
      case "running":
        return <Badge variant="info" className="text-[10px] animate-pulse">Running</Badge>;
      case "queued":
        return <Badge variant="secondary" className="text-[10px]">Queued</Badge>;
      default:
        return <Badge variant="secondary" className="text-[10px]">{verdict || "Pending"}</Badge>;
    }
  };

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toastMsg && (
        <div
          className={`flex items-center justify-between rounded-lg p-3 text-xs border ${
            toastMsg.type === "success"
              ? "bg-emerald-950/40 border-emerald-500/30 text-emerald-300"
              : "bg-red-950/40 border-red-500/30 text-red-300"
          }`}
        >
          <span>{toastMsg.text}</span>
          <button onClick={() => setToastMsg(null)} className="text-zinc-400 hover:text-white">
            ✕
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-white flex items-center gap-2">
            <Terminal className="h-5 w-5 text-red-400" />
            Submission & Online Judge Monitoring
          </h2>
          <p className="text-xs text-zinc-400 mt-0.5">
            Real-time feed of player code evaluations, judge worker performance metrics, and safe queue re-dispatching.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={fetchSubmissions}
            className="border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 text-xs gap-1.5"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </Button>
        </div>
      </div>

      {/* Filter Bar */}
      <Card className="border-zinc-800/80 bg-zinc-900/60 p-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <select
              value={verdictFilter}
              onChange={(e) => {
                setVerdictFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-md border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-300 focus:outline-none focus:border-red-500"
            >
              <option value="all">All Verdicts</option>
              <option value="accepted">Accepted</option>
              <option value="wrong_answer">Wrong Answer</option>
              <option value="time_limit_exceeded">Time Limit Exceeded</option>
              <option value="memory_limit_exceeded">Memory Limit Exceeded</option>
              <option value="runtime_error">Runtime Error</option>
              <option value="compilation_error">Compilation Error</option>
              <option value="queued">Queued</option>
              <option value="running">Running</option>
            </select>

            <select
              value={languageFilter}
              onChange={(e) => {
                setLanguageFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-md border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-300 focus:outline-none focus:border-red-500"
            >
              <option value="all">All Languages</option>
              <option value="python">Python</option>
              <option value="javascript">JavaScript</option>
              <option value="typescript">TypeScript</option>
              <option value="cpp">C++</option>
              <option value="java">Java</option>
            </select>
          </div>

          <div className="text-xs text-zinc-500">
            Total persisted submissions: <strong className="text-zinc-300">{totalCount}</strong>
          </div>
        </div>
      </Card>

      {/* Submissions Data Table */}
      <Card className="border-zinc-800/80 bg-zinc-900/60 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-zinc-800/80 bg-zinc-950/60 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              <tr>
                <th className="px-4 py-3">Submission ID</th>
                <th className="px-4 py-3">Submitter</th>
                <th className="px-4 py-3">Problem</th>
                <th className="px-4 py-3">Language</th>
                <th className="px-4 py-3">Verdict</th>
                <th className="px-4 py-3">Passed</th>
                <th className="px-4 py-3">Execution</th>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/50">
              {loading ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-zinc-500">
                    <div className="flex items-center justify-center gap-2">
                      <RefreshCw className="h-4 w-4 animate-spin text-red-500" />
                      <span>Loading submissions feed...</span>
                    </div>
                  </td>
                </tr>
              ) : submissions.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-zinc-500">
                    No submissions found matching criteria.
                  </td>
                </tr>
              ) : (
                submissions.map((sub) => (
                  <tr key={sub._id} className="hover:bg-zinc-800/30 transition">
                    <td className="px-4 py-3 font-mono text-[11px] text-zinc-400">
                      {sub._id.slice(-8)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-zinc-200">
                        {sub.userId?.username || "Player"}
                      </div>
                      <div className="text-[10px] text-zinc-500 truncate max-w-[140px]">
                        {sub.userId?.email || "—"}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-zinc-200 truncate max-w-[180px]">
                        {sub.problemId?.title || "Unknown Problem"}
                      </div>
                      {sub.problemId?.difficulty && (
                        <div className="text-[10px] font-mono text-zinc-500 uppercase">
                          {sub.problemId.difficulty}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 uppercase font-mono text-[10px] text-zinc-300">
                      {sub.language}
                    </td>
                    <td className="px-4 py-3">{getVerdictBadge(sub.verdict)}</td>
                    <td className="px-4 py-3 font-mono text-[11px]">
                      <span className={sub.passedTestCases === sub.totalTestCases && sub.totalTestCases > 0 ? "text-emerald-400 font-bold" : "text-zinc-400"}>
                        {sub.passedTestCases}
                      </span>
                      <span className="text-zinc-600"> / {sub.totalTestCases}</span>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-zinc-400">
                      {sub.executionTimeMs}ms • {sub.memoryUsedMb}MB
                    </td>
                    <td className="px-4 py-3 text-[11px] text-zinc-400">
                      {new Date(sub.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                      <div className="text-[10px] text-zinc-600">
                        {new Date(sub.createdAt).toLocaleDateString([], { month: "short", day: "numeric" })}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => openDetails(sub._id)}
                          className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white transition"
                          title="Inspect code and test case outputs"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => handleRejudge(sub._id)}
                          disabled={rejudgingId === sub._id}
                          className="rounded p-1 text-orange-400 hover:bg-orange-950/40 transition"
                          title="Rejudge submission"
                        >
                          <RotateCcw className={`h-3.5 w-3.5 ${rejudgingId === sub._id ? "animate-spin" : ""}`} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between border-t border-zinc-800/80 bg-zinc-950/60 px-4 py-2.5 text-xs text-zinc-400">
          <span>
            Page <strong className="text-zinc-200">{page}</strong> of{" "}
            <strong className="text-zinc-200">{totalPages}</strong>
          </span>
          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="h-7 border-zinc-800 bg-zinc-900 text-xs px-2"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="h-7 border-zinc-800 bg-zinc-900 text-xs px-2"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </Card>

      {/* Submission Inspector Modal */}
      <Dialog open={detailModalOpen} onOpenChange={setDetailModalOpen}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto bg-zinc-900 border-zinc-800 text-zinc-100">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-white flex items-center justify-between">
              <span className="flex items-center gap-2">
                <Code2 className="h-4 w-4 text-orange-400" />
                Submission Diagnostics: {selectedSub?._id.slice(-8)}
              </span>
              {selectedSub && getVerdictBadge(selectedSub.verdict)}
            </DialogTitle>
            <DialogDescription className="text-xs text-zinc-400">
              Detailed execution trace, source code, and test case evaluation breakdown.
            </DialogDescription>
          </DialogHeader>

          {detailLoading ? (
            <div className="py-16 text-center text-zinc-500 text-xs">
              <RefreshCw className="h-5 w-5 animate-spin mx-auto text-orange-400 mb-2" />
              Loading complete submission telemetry...
            </div>
          ) : selectedSub ? (
            <div className="space-y-4 mt-3 text-xs">
              {/* Meta Grid */}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 bg-zinc-950 p-3 rounded-lg border border-zinc-800">
                <div>
                  <span className="text-zinc-500 text-[10px] uppercase">Problem</span>
                  <div className="font-semibold text-zinc-200 truncate">
                    {selectedSub.problemId?.title || "Problem"}
                  </div>
                </div>
                <div>
                  <span className="text-zinc-500 text-[10px] uppercase">Submitter</span>
                  <div className="font-semibold text-zinc-200 truncate">
                    {selectedSub.userId?.username || "Player"}
                  </div>
                </div>
                <div>
                  <span className="text-zinc-500 text-[10px] uppercase">Language</span>
                  <div className="font-mono text-zinc-200 uppercase">{selectedSub.language}</div>
                </div>
                <div>
                  <span className="text-zinc-500 text-[10px] uppercase">Metrics</span>
                  <div className="font-mono text-zinc-200">
                    {selectedSub.executionTimeMs}ms • {selectedSub.memoryUsedMb}MB
                  </div>
                </div>
              </div>

              {/* Compilation Error Banner (if any) */}
              {selectedSub.compilationError && (
                <div className="rounded border border-red-500/40 bg-red-950/40 p-3 text-xs text-red-300">
                  <div className="font-bold flex items-center gap-1.5 mb-1 text-red-400">
                    <AlertTriangle className="h-4 w-4" />
                    <span>Compilation / Build Error</span>
                  </div>
                  <pre className="font-mono text-[11px] whitespace-pre-wrap bg-zinc-950 p-2 rounded text-red-200 border border-red-900/40">
                    {selectedSub.compilationError}
                  </pre>
                </div>
              )}

              {/* Source Code Box */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="font-semibold text-zinc-300 flex items-center gap-1.5">
                    <Terminal className="h-3.5 w-3.5 text-zinc-400" />
                    <span>Submitted Source Code ({selectedSub.code?.length || 0} bytes)</span>
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={copyCodeToClipboard}
                    className="h-6 text-[11px] border-zinc-800 bg-zinc-950 text-zinc-300 px-2 gap-1"
                  >
                    {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                    <span>{copied ? "Copied" : "Copy Code"}</span>
                  </Button>
                </div>
                <pre className="max-h-60 overflow-y-auto rounded-lg border border-zinc-800 bg-zinc-950 p-3 font-mono text-[11px] text-zinc-200 leading-relaxed">
                  {selectedSub.code}
                </pre>
              </div>

              {/* Test Cases Results Breakdown */}
              <div>
                <div className="font-semibold text-zinc-300 mb-2 flex items-center justify-between">
                  <span>
                    Test Case Results ({selectedSub.passedTestCases} of {selectedSub.totalTestCases} passed)
                  </span>
                </div>

                {(!selectedSub.testCaseResults || selectedSub.testCaseResults.length === 0) ? (
                  <div className="text-zinc-500 italic text-xs bg-zinc-950 p-3 rounded border border-zinc-800 text-center">
                    No individual test case traces recorded yet.
                  </div>
                ) : (
                  <div className="space-y-1.5 max-h-56 overflow-y-auto">
                    {selectedSub.testCaseResults.map((tc) => (
                      <div
                        key={tc.testCaseIndex}
                        className={`rounded border p-2 text-xs flex items-center justify-between ${
                          tc.passed
                            ? "border-emerald-500/20 bg-emerald-950/10 text-emerald-300"
                            : "border-red-500/20 bg-red-950/10 text-red-300"
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          {tc.passed ? (
                            <CheckCircle className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                          ) : (
                            <XCircle className="h-3.5 w-3.5 text-red-400 shrink-0" />
                          )}
                          <span className="font-mono font-medium">Test Case #{tc.testCaseIndex + 1}</span>
                          <span className="text-[10px] text-zinc-500">
                            {tc.isSample ? "(Sample)" : "(Hidden)"}
                          </span>
                        </div>
                        <div className="font-mono text-[11px] text-zinc-400">
                          {tc.executionTimeMs}ms • {tc.memoryUsedMb}MB
                          {tc.error && <span className="ml-2 text-red-400 font-bold">[{tc.error}]</span>}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Actions Footer */}
              <div className="flex items-center justify-between pt-3 border-t border-zinc-800">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleRejudge(selectedSub._id)}
                  disabled={rejudgingId === selectedSub._id}
                  className="border-orange-500/30 bg-orange-950/30 text-orange-400 hover:bg-orange-900/50 text-xs gap-1.5"
                >
                  <RotateCcw className={`h-3.5 w-3.5 ${rejudgingId === selectedSub._id ? "animate-spin" : ""}`} />
                  <span>Rejudge Submission</span>
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setDetailModalOpen(false)}
                  className="border-zinc-800 text-xs"
                >
                  Close
                </Button>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
