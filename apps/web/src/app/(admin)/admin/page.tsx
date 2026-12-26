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
  StatCard,
} from "@skillhill/ui";
import {
  Users,
  Code2,
  Terminal,
  Trophy,
  ShieldCheck,
  RefreshCw,
  ArrowRight,
  CheckCircle2,
  XCircle,
  Clock,
  AlertTriangle,
  History,
  Plus,
  Server,
  ShieldAlert,
} from "lucide-react";

interface AdminStats {
  userCount: number;
  problemCount: number;
  submissionCount: number;
  acceptedSubmissionCount: number;
  acceptanceRate: number;
  activeContestCount: number;
  upcomingContestCount: number;
  completedContestCount: number;
  contestCount: number;
  pendingKycCount: number;
  gatewayStatus: string;
  paymentsEnabled: boolean;
  recentSubmissions: Array<{
    _id: string;
    userId?: { username?: string; email?: string };
    problemId?: { title?: string; slug?: string; difficulty?: string };
    language: string;
    verdict: string;
    executionTimeMs: number;
    memoryUsedMb: number;
    createdAt: string;
  }>;
  recentActivity: Array<{
    _id: string;
    adminEmail: string;
    action: string;
    targetType: string;
    targetId?: string;
    createdAt: string;
  }>;
}

export default function AdminOverviewPage() {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchStats = useCallback(async () => {
    try {
      setError(null);
      const res = await apiClient<AdminStats>("/api/admin/stats");
      setStats(res.data);
    } catch (err: any) {
      setError(err.message || "Failed to load administrative telemetry");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  const handleRefresh = () => {
    setRefreshing(true);
    fetchStats();
  };

  const getVerdictBadge = (verdict: string) => {
    switch (verdict?.toLowerCase()) {
      case "accepted":
        return <Badge variant="success" className="text-[10px]">Accepted</Badge>;
      case "wrong_answer":
        return <Badge variant="danger" className="text-[10px]">Wrong Answer</Badge>;
      case "time_limit_exceeded":
        return <Badge variant="warning" className="text-[10px]">TLE</Badge>;
      case "memory_limit_exceeded":
        return <Badge variant="warning" className="text-[10px]">MLE</Badge>;
      case "compilation_error":
        return <Badge variant="danger" className="text-[10px]">Compile Error</Badge>;
      case "running":
        return <Badge variant="info" className="text-[10px]">Judging</Badge>;
      case "queued":
        return <Badge variant="secondary" className="text-[10px]">Queued</Badge>;
      default:
        return <Badge variant="secondary" className="text-[10px]">{verdict || "Pending"}</Badge>;
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-64 animate-pulse rounded bg-zinc-800" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-xl bg-zinc-900 border border-zinc-800/60" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="h-80 animate-pulse rounded-xl bg-zinc-900 border border-zinc-800/60" />
          <div className="h-80 animate-pulse rounded-xl bg-zinc-900 border border-zinc-800/60" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Title & Controls */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-white">System Telemetry & Controls</h2>
          <p className="text-xs text-zinc-400 mt-0.5">
            Real-time authoritative platform health, database counts, and live judging pipeline stats.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleRefresh}
            disabled={refreshing}
            className="border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 text-xs gap-1.5"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin text-orange-400" : ""}`} />
            <span>{refreshing ? "Updating..." : "Refresh"}</span>
          </Button>
          <Link href="/admin/problems">
            <Button
              variant="primary"
              size="sm"
              className="bg-red-600 hover:bg-red-500 text-white text-xs gap-1.5 font-semibold"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Create Problem</span>
            </Button>
          </Link>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-500/40 bg-red-950/30 p-4 text-xs text-red-300 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-red-400 shrink-0" />
            <span>{error}</span>
          </div>
          <Button variant="outline" size="sm" onClick={fetchStats} className="text-xs border-red-800">
            Retry
          </Button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Link href="/admin/users" className="transition hover:scale-[1.01]">
          <StatCard
            label="Total Users"
            value={stats?.userCount ?? 0}
            hint={`${stats?.pendingKycCount ?? 0} KYC pending`}
            className="border-zinc-800/80 bg-zinc-900/60 hover:border-zinc-700"
          />
        </Link>
        <Link href="/admin/problems" className="transition hover:scale-[1.01]">
          <StatCard
            label="Problem Bank"
            value={stats?.problemCount ?? 0}
            hint="Published challenges"
            className="border-zinc-800/80 bg-zinc-900/60 hover:border-zinc-700"
          />
        </Link>
        <Link href="/admin/submissions" className="transition hover:scale-[1.01]">
          <StatCard
            label="Total Submissions"
            value={stats?.submissionCount ?? 0}
            hint={`${stats?.acceptanceRate ?? 0}% accepted rate`}
            className="border-zinc-800/80 bg-zinc-900/60 hover:border-zinc-700"
          />
        </Link>
        <Link href="/admin/contests" className="transition hover:scale-[1.01]">
          <StatCard
            label="Contests"
            value={stats?.contestCount ?? 0}
            hint={`${stats?.activeContestCount ?? 0} Live, ${stats?.upcomingContestCount ?? 0} Scheduled`}
            className="border-zinc-800/80 bg-zinc-900/60 hover:border-zinc-700"
          />
        </Link>
      </div>

      {/* Operational Modules Bar */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="flex items-center justify-between rounded-xl border border-zinc-800/80 bg-zinc-900/40 p-3.5">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-emerald-500/10 p-2 text-emerald-400 border border-emerald-500/20">
              <Server className="h-4 w-4" />
            </div>
            <div>
              <div className="text-xs font-semibold text-zinc-200">Execution Sandbox</div>
              <div className="text-[11px] text-zinc-500">Node, Python, C++, Java Workers</div>
            </div>
          </div>
          <Badge variant="success" className="text-[10px]">Operational</Badge>
        </div>

        <div className="flex items-center justify-between rounded-xl border border-zinc-800/80 bg-zinc-900/40 p-3.5">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-amber-500/10 p-2 text-amber-400 border border-amber-500/20">
              <ShieldAlert className="h-4 w-4" />
            </div>
            <div>
              <div className="text-xs font-semibold text-zinc-200">Financial Gateways</div>
              <div className="text-[11px] text-zinc-500">PAYMENT_ENABLED=false (Safety)</div>
            </div>
          </div>
          <Badge variant="warning" className="text-[10px]">Locked</Badge>
        </div>

        <Link
          href="/admin/kyc"
          className="flex items-center justify-between rounded-xl border border-zinc-800/80 bg-zinc-900/40 p-3.5 hover:border-zinc-700 transition"
        >
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-blue-500/10 p-2 text-blue-400 border border-blue-500/20">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <div>
              <div className="text-xs font-semibold text-zinc-200">KYC Moderation Queue</div>
              <div className="text-[11px] text-zinc-500">{stats?.pendingKycCount ?? 0} Pending Review</div>
            </div>
          </div>
          <Badge variant={stats?.pendingKycCount ? "warning" : "secondary"} className="text-[10px]">
            {stats?.pendingKycCount ? `${stats.pendingKycCount} Actions` : "Clear"}
          </Badge>
        </Link>
      </div>

      {/* Two Columns: Recent Submissions & Recent Audit Trail */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Recent Submissions */}
        <Card className="border-zinc-800/80 bg-zinc-900/60">
          <CardHeader className="pb-3 flex flex-row items-center justify-between border-b border-zinc-800/60">
            <div>
              <CardTitle className="text-sm font-semibold text-zinc-100 flex items-center gap-2">
                <Terminal className="h-4 w-4 text-orange-400" />
                Live Submissions
              </CardTitle>
              <CardDescription className="text-xs text-zinc-500">
                Authoritative verdicts recorded by the judge worker
              </CardDescription>
            </div>
            <Link
              href="/admin/submissions"
              className="text-xs font-medium text-orange-400 hover:text-orange-300 flex items-center gap-1"
            >
              <span>View All</span>
              <ArrowRight className="h-3 w-3" />
            </Link>
          </CardHeader>

          <CardContent className="pt-3">
            {(!stats?.recentSubmissions || stats.recentSubmissions.length === 0) ? (
              <div className="py-8 text-center text-xs text-zinc-500">
                No submissions recorded yet in the database.
              </div>
            ) : (
              <div className="divide-y divide-zinc-800/50">
                {stats.recentSubmissions.map((sub) => (
                  <div key={sub._id} className="py-2.5 flex items-center justify-between text-xs">
                    <div className="min-w-0 pr-2">
                      <div className="font-medium text-zinc-200 truncate">
                        {sub.problemId?.title || "Unknown Problem"}
                      </div>
                      <div className="text-[11px] text-zinc-500 flex items-center gap-2 mt-0.5">
                        <span>by <strong className="text-zinc-400">{sub.userId?.username || "Player"}</strong></span>
                        <span>•</span>
                        <span className="uppercase text-[10px] font-mono text-zinc-400">{sub.language}</span>
                        <span>•</span>
                        <span>{new Date(sub.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {getVerdictBadge(sub.verdict)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Security & Audit Log Stream */}
        <Card className="border-zinc-800/80 bg-zinc-900/60">
          <CardHeader className="pb-3 flex flex-row items-center justify-between border-b border-zinc-800/60">
            <div>
              <CardTitle className="text-sm font-semibold text-zinc-100 flex items-center gap-2">
                <History className="h-4 w-4 text-red-400" />
                Staff Audit Trail
              </CardTitle>
              <CardDescription className="text-xs text-zinc-500">
                Immutable records of administrative mutations
              </CardDescription>
            </div>
            <Link
              href="/admin/audit"
              className="text-xs font-medium text-red-400 hover:text-red-300 flex items-center gap-1"
            >
              <span>View All</span>
              <ArrowRight className="h-3 w-3" />
            </Link>
          </CardHeader>

          <CardContent className="pt-3">
            {(!stats?.recentActivity || stats.recentActivity.length === 0) ? (
              <div className="py-8 text-center text-xs text-zinc-500">
                No administrative actions logged yet.
              </div>
            ) : (
              <div className="divide-y divide-zinc-800/50">
                {stats.recentActivity.map((log) => (
                  <div key={log._id} className="py-2.5 flex items-center justify-between text-xs">
                    <div className="min-w-0 pr-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] font-semibold text-zinc-200">
                          {log.action}
                        </span>
                        <Badge variant="secondary" className="text-[9px] uppercase px-1 py-0">
                          {log.targetType}
                        </Badge>
                      </div>
                      <div className="text-[11px] text-zinc-500 mt-0.5">
                        by <strong className="text-zinc-400">{log.adminEmail}</strong> •{" "}
                        {new Date(log.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </div>
                    <span className="text-[10px] text-zinc-500 font-mono">
                      {log.targetId ? log.targetId.slice(-6) : ""}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
