"use client";

import React, { useEffect, useState, useCallback } from "react";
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
  History,
  Search,
  RefreshCw,
  ShieldAlert,
  Terminal,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileJson,
} from "lucide-react";

interface AuditLogItem {
  _id: string;
  adminId: string;
  adminEmail: string;
  action: string;
  targetType: "problem" | "contest" | "user" | "submission" | "kyc" | "system";
  targetId?: string;
  metadata?: Record<string, any>;
  ip?: string;
  createdAt: string;
}

export default function AdminAuditPage() {
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [targetTypeFilter, setTargetTypeFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // Inspector Modal
  const [selectedLog, setSelectedLog] = useState<AuditLogItem | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const fetchLogs = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (targetTypeFilter !== "all") params.set("targetType", targetTypeFilter);
      params.set("page", page.toString());
      params.set("limit", "25");

      const res = await apiClient<{ data: AuditLogItem[]; pagination: { totalPages: number; total: number } }>(
        `/api/admin/audit?${params.toString()}`
      );

      const items = (res as any).data || (res as any);
      setLogs(Array.isArray(items) ? items : items?.data || []);
      if ((res as any).pagination) {
        setTotalPages((res as any).pagination.totalPages || 1);
        setTotalCount((res as any).pagination.total || 0);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [targetTypeFilter, page]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const openLogDetails = (log: AuditLogItem) => {
    setSelectedLog(log);
    setModalOpen(true);
  };

  const getTargetBadge = (type: string) => {
    switch (type) {
      case "problem":
        return <Badge variant="info" className="text-[9px] uppercase">Problem</Badge>;
      case "contest":
        return <Badge variant="warning" className="text-[9px] uppercase">Contest</Badge>;
      case "user":
        return <Badge variant="danger" className="text-[9px] uppercase">User</Badge>;
      case "submission":
        return <Badge variant="secondary" className="text-[9px] uppercase">Submission</Badge>;
      case "kyc":
        return <Badge variant="success" className="text-[9px] uppercase">KYC</Badge>;
      default:
        return <Badge variant="secondary" className="text-[9px] uppercase">{type}</Badge>;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-white flex items-center gap-2">
            <History className="h-5 w-5 text-red-400" />
            Immutable Administrative Audit Trail
          </h2>
          <p className="text-xs text-zinc-400 mt-0.5">
            Cryptographically attributed stream of staff actions, security boundary changes, and database modifications.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={fetchLogs}
            className="border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 text-xs gap-1.5"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </Button>
        </div>
      </div>

      {/* Filter Bar */}
      <Card className="border-zinc-800/80 bg-zinc-900/60 p-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <select
              value={targetTypeFilter}
              onChange={(e) => {
                setTargetTypeFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-md border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-300 focus:outline-none focus:border-red-500"
            >
              <option value="all">All Audit Categories</option>
              <option value="problem">Problems</option>
              <option value="contest">Contests</option>
              <option value="submission">Submissions</option>
              <option value="user">Users</option>
              <option value="kyc">KYC</option>
            </select>
          </div>

          <div className="text-xs text-zinc-500">
            Total recorded audit events: <strong className="text-zinc-300">{totalCount}</strong>
          </div>
        </div>
      </Card>

      {/* Logs Table */}
      <Card className="border-zinc-800/80 bg-zinc-900/60 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-zinc-800/80 bg-zinc-950/60 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              <tr>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Staff Actor</th>
                <th className="px-4 py-3">Action Signature</th>
                <th className="px-4 py-3">Target Module</th>
                <th className="px-4 py-3">Target ID</th>
                <th className="px-4 py-3">Origin IP</th>
                <th className="px-4 py-3 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/50">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-zinc-500">
                    <div className="flex items-center justify-center gap-2">
                      <RefreshCw className="h-4 w-4 animate-spin text-red-500" />
                      <span>Loading audit trail...</span>
                    </div>
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-zinc-500">
                    No audit records found matching criteria.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log._id} className="hover:bg-zinc-800/30 transition">
                    <td className="px-4 py-3 font-mono text-[11px] text-zinc-400">
                      {new Date(log.createdAt).toLocaleString([], {
                        month: "short",
                        day: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                        second: "2-digit",
                      })}
                    </td>
                    <td className="px-4 py-3 font-medium text-zinc-200">
                      {log.adminEmail}
                    </td>
                    <td className="px-4 py-3 font-mono text-zinc-300 font-semibold">
                      {log.action}
                    </td>
                    <td className="px-4 py-3">{getTargetBadge(log.targetType)}</td>
                    <td className="px-4 py-3 font-mono text-[11px] text-zinc-500">
                      {log.targetId ? log.targetId.slice(-8) : "—"}
                    </td>
                    <td className="px-4 py-3 font-mono text-[10px] text-zinc-500">
                      {log.ip || "127.0.0.1"}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => openLogDetails(log)}
                        className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white transition"
                        title="View payload metadata"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>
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

      {/* Details Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-lg bg-zinc-900 border-zinc-800 text-zinc-100">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-white flex items-center gap-2">
              <FileJson className="h-4 w-4 text-red-400" />
              Audit Entry Metadata
            </DialogTitle>
            <DialogDescription className="text-xs text-zinc-400">
              Structured mutation payload recorded for action: <code>{selectedLog?.action}</code>
            </DialogDescription>
          </DialogHeader>

          {selectedLog && (
            <div className="space-y-3 mt-3 text-xs">
              <div className="bg-zinc-950 p-3 rounded border border-zinc-800 space-y-1 font-mono text-[11px]">
                <div><span className="text-zinc-500">Log ID: </span>{selectedLog._id}</div>
                <div><span className="text-zinc-500">Actor: </span>{selectedLog.adminEmail}</div>
                <div><span className="text-zinc-500">Target Type: </span>{selectedLog.targetType}</div>
                <div><span className="text-zinc-500">Target ID: </span>{selectedLog.targetId || "N/A"}</div>
                <div><span className="text-zinc-500">Origin IP: </span>{selectedLog.ip || "127.0.0.1"}</div>
                <div><span className="text-zinc-500">Timestamp: </span>{new Date(selectedLog.createdAt).toISOString()}</div>
              </div>

              <div>
                <span className="font-semibold text-zinc-300 text-xs mb-1 block">
                  Action Metadata Payload
                </span>
                <pre className="max-h-60 overflow-y-auto rounded bg-zinc-950 p-3 font-mono text-[11px] text-zinc-300 border border-zinc-800 whitespace-pre-wrap">
                  {JSON.stringify(selectedLog.metadata || {}, null, 2)}
                </pre>
              </div>

              <div className="flex justify-end pt-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setModalOpen(false)}
                  className="border-zinc-800 text-xs"
                >
                  Close
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
