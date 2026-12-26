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
  Trophy,
  Plus,
  Search,
  Edit,
  Trash2,
  Calendar,
  Clock,
  Users,
  CheckCircle,
  AlertCircle,
  Play,
  Square,
  RefreshCw,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  Info,
} from "lucide-react";

interface ContestItem {
  _id: string;
  title: string;
  slug: string;
  description: string;
  rules?: string;
  status: "draft" | "upcoming" | "registration_open" | "live" | "frozen" | "ended" | "settled" | "cancelled";
  startTime: string;
  endTime: string;
  durationMinutes: number;
  entryFeePaise: number;
  prizePoolPaise: number;
  currentParticipants: number;
  registeredUserIds?: Array<any>;
  problemIds?: Array<any>;
  isPublished: boolean;
  createdAt: string;
}

interface ProblemOption {
  _id: string;
  title: string;
  slug: string;
  difficulty: string;
}

export default function AdminContestsPage() {
  const [contests, setContests] = useState<ContestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // Available problems for picker
  const [availableProblems, setAvailableProblems] = useState<ProblemOption[]>([]);

  // Dialog State
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Form Fields
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [rules, setRules] = useState("");
  const [status, setStatus] = useState<ContestItem["status"]>("registration_open");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [durationMinutes, setDurationMinutes] = useState(120);
  const [selectedProblemIds, setSelectedProblemIds] = useState<string[]>([]);
  const [isPublished, setIsPublished] = useState(true);

  // Detail Modal State
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [selectedContest, setSelectedContest] = useState<ContestItem | null>(null);

  // Delete Modal State
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [contestToDelete, setContestToDelete] = useState<ContestItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Toast
  const [toastMsg, setToastMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const fetchContests = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (search) params.set("search", search);
      if (statusFilter !== "all") params.set("status", statusFilter);
      params.set("page", page.toString());
      params.set("limit", "15");

      const res = await apiClient<{ data: ContestItem[]; pagination: { totalPages: number; total: number } }>(
        `/api/admin/contests?${params.toString()}`
      );

      const items = (res as any).data || (res as any);
      setContests(Array.isArray(items) ? items : items?.data || []);
      if ((res as any).pagination) {
        setTotalPages((res as any).pagination.totalPages || 1);
        setTotalCount((res as any).pagination.total || 0);
      }
    } catch (err: any) {
      setToastMsg({ type: "error", text: err.message || "Failed to load contests" });
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, page]);

  useEffect(() => {
    fetchContests();
  }, [fetchContests]);

  // Load problem options for the contest problem picker
  useEffect(() => {
    apiClient<{ data: ProblemOption[] }>("/api/admin/problems?limit=100")
      .then((res) => {
        const list = (res as any).data || (res as any);
        setAvailableProblems(Array.isArray(list) ? list : list?.data || []);
      })
      .catch(() => {});
  }, []);

  const openCreateDialog = () => {
    setEditingId(null);
    setTitle("");
    setSlug("");
    setDescription("Skill Hill official weekly competitive coding arena.");
    setRules("1. Individual participation only.\n2. Standard score + penalty tiebreaking.");
    setStatus("registration_open");

    const now = new Date();
    const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const end = new Date(tomorrow.getTime() + 2 * 60 * 60 * 1000);

    setStartTime(tomorrow.toISOString().slice(0, 16));
    setEndTime(end.toISOString().slice(0, 16));
    setDurationMinutes(120);
    setSelectedProblemIds([]);
    setIsPublished(true);
    setFormError(null);
    setDialogOpen(true);
  };

  const openEditDialog = (c: ContestItem) => {
    setEditingId(c._id);
    setTitle(c.title);
    setSlug(c.slug);
    setDescription(c.description);
    setRules(c.rules || "");
    setStatus(c.status);
    setStartTime(new Date(c.startTime).toISOString().slice(0, 16));
    setEndTime(new Date(c.endTime).toISOString().slice(0, 16));
    setDurationMinutes(c.durationMinutes || 120);
    setSelectedProblemIds(
      Array.isArray(c.problemIds)
        ? c.problemIds.map((p) => (typeof p === "object" ? p._id : p))
        : []
    );
    setIsPublished(c.isPublished !== false);
    setFormError(null);
    setDialogOpen(true);
  };

  const handleSaveContest = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!title.trim()) {
      setFormError("Contest title is required");
      return;
    }
    if (!startTime || !endTime) {
      setFormError("Start and End times are required");
      return;
    }
    if (new Date(endTime) <= new Date(startTime)) {
      setFormError("End time must be strictly after start time");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        slug: slug.trim() || undefined,
        description,
        rules,
        status,
        startTime: new Date(startTime).toISOString(),
        endTime: new Date(endTime).toISOString(),
        durationMinutes: Number(durationMinutes) || 120,
        problemIds: selectedProblemIds,
        isPublished,
      };

      if (editingId) {
        await apiClient(`/api/admin/contests/${editingId}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        setToastMsg({ type: "success", text: `Contest "${title}" updated successfully.` });
      } else {
        await apiClient("/api/admin/contests", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setToastMsg({ type: "success", text: `Contest "${title}" created successfully.` });
      }

      setDialogOpen(false);
      fetchContests();
    } catch (err: any) {
      setFormError(err.message || "Failed to save contest");
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatusChange = async (contestId: string, newStatus: ContestItem["status"]) => {
    try {
      await apiClient(`/api/admin/contests/${contestId}`, {
        method: "PUT",
        body: JSON.stringify({ status: newStatus }),
      });
      setToastMsg({ type: "success", text: `Contest transitioned to "${newStatus}".` });
      fetchContests();
      if (selectedContest && selectedContest._id === contestId) {
        setSelectedContest({ ...selectedContest, status: newStatus });
      }
    } catch (err: any) {
      setToastMsg({ type: "error", text: err.message || "Failed to update contest status" });
    }
  };

  const handleDeleteContest = async () => {
    if (!contestToDelete) return;
    setDeleting(true);
    try {
      await apiClient(`/api/admin/contests/${contestToDelete._id}`, {
        method: "DELETE",
      });
      setToastMsg({ type: "success", text: `Contest "${contestToDelete.title}" deleted.` });
      setDeleteModalOpen(false);
      setContestToDelete(null);
      fetchContests();
    } catch (err: any) {
      setToastMsg({ type: "error", text: err.message || "Failed to delete contest" });
    } finally {
      setDeleting(false);
    }
  };

  const toggleProblemSelection = (problemId: string) => {
    setSelectedProblemIds((prev) =>
      prev.includes(problemId) ? prev.filter((id) => id !== problemId) : [...prev, problemId]
    );
  };

  const getStatusBadge = (st: ContestItem["status"]) => {
    switch (st) {
      case "live":
        return <Badge variant="success" className="animate-pulse text-[10px]">● Live Now</Badge>;
      case "registration_open":
        return <Badge variant="info" className="text-[10px]">Registration Open</Badge>;
      case "upcoming":
        return <Badge variant="warning" className="text-[10px]">Upcoming</Badge>;
      case "ended":
        return <Badge variant="secondary" className="text-[10px]">Ended</Badge>;
      case "settled":
        return <Badge variant="success" className="text-[10px]">Settled</Badge>;
      case "cancelled":
        return <Badge variant="danger" className="text-[10px]">Cancelled</Badge>;
      default:
        return <Badge variant="secondary" className="text-[10px]">{st}</Badge>;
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
            <Trophy className="h-5 w-5 text-red-400" />
            Contest & Arena Administration
          </h2>
          <p className="text-xs text-zinc-400 mt-0.5">
            Schedule tournaments, manage associated challenge sets, track participants, and manage live arena status.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={fetchContests}
            className="border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 text-xs gap-1.5"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={openCreateDialog}
            className="bg-red-600 hover:bg-red-500 text-white text-xs gap-1.5 font-semibold"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Schedule Contest</span>
          </Button>
        </div>
      </div>

      {/* Filter Bar */}
      <Card className="border-zinc-800/80 bg-zinc-900/60 p-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-zinc-500" />
            <Input
              type="text"
              placeholder="Search contest title or slug..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="pl-9 bg-zinc-950 border-zinc-800 text-xs text-white placeholder:text-zinc-500"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-md border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-300 focus:outline-none focus:border-red-500"
            >
              <option value="all">All Arena Statuses</option>
              <option value="live">● Live</option>
              <option value="registration_open">Registration Open</option>
              <option value="upcoming">Upcoming</option>
              <option value="ended">Ended</option>
              <option value="settled">Settled</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>
        </div>
      </Card>

      {/* Contests Data Table */}
      <Card className="border-zinc-800/80 bg-zinc-900/60 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-zinc-800/80 bg-zinc-950/60 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              <tr>
                <th className="px-4 py-3">Contest Title</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Schedule Window</th>
                <th className="px-4 py-3">Duration</th>
                <th className="px-4 py-3">Problems</th>
                <th className="px-4 py-3">Participants</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/50">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-zinc-500">
                    <div className="flex items-center justify-center gap-2">
                      <RefreshCw className="h-4 w-4 animate-spin text-red-500" />
                      <span>Loading contests catalog...</span>
                    </div>
                  </td>
                </tr>
              ) : contests.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-zinc-500">
                    No contests registered yet in database.
                  </td>
                </tr>
              ) : (
                contests.map((c) => {
                  const probCount = Array.isArray(c.problemIds) ? c.problemIds.length : 0;
                  const regCount = Array.isArray(c.registeredUserIds)
                    ? c.registeredUserIds.length
                    : c.currentParticipants || 0;

                  return (
                    <tr key={c._id} className="hover:bg-zinc-800/30 transition">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-zinc-200">{c.title}</div>
                        <div className="text-[11px] font-mono text-zinc-500">/contests/{c.slug}</div>
                      </td>
                      <td className="px-4 py-3">{getStatusBadge(c.status)}</td>
                      <td className="px-4 py-3 text-[11px] text-zinc-400">
                        <div>{new Date(c.startTime).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</div>
                        <div className="text-zinc-600">to {new Date(c.endTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</div>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-zinc-300">
                        {c.durationMinutes} min
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-zinc-300">
                        {probCount} {probCount === 1 ? "problem" : "problems"}
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-zinc-300">
                        {regCount} {regCount === 1 ? "player" : "players"}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {c.status !== "live" && (
                            <button
                              onClick={() => handleQuickStatusChange(c._id, "live")}
                              className="rounded bg-emerald-950/40 border border-emerald-800/50 px-2 py-1 text-[10px] font-semibold text-emerald-400 hover:bg-emerald-900/50 transition flex items-center gap-1"
                              title="Start contest now"
                            >
                              <Play className="h-2.5 w-2.5 fill-current" />
                              <span>Go Live</span>
                            </button>
                          )}
                          {c.status === "live" && (
                            <button
                              onClick={() => handleQuickStatusChange(c._id, "ended")}
                              className="rounded bg-amber-950/40 border border-amber-800/50 px-2 py-1 text-[10px] font-semibold text-amber-400 hover:bg-amber-900/50 transition flex items-center gap-1"
                              title="End contest now"
                            >
                              <Square className="h-2.5 w-2.5 fill-current" />
                              <span>End</span>
                            </button>
                          )}
                          <button
                            onClick={() => {
                              setSelectedContest(c);
                              setDetailModalOpen(true);
                            }}
                            className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white transition"
                            title="Inspect details"
                          >
                            <Info className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => openEditDialog(c)}
                            className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white transition"
                            title="Edit contest"
                          >
                            <Edit className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => {
                              setContestToDelete(c);
                              setDeleteModalOpen(true);
                            }}
                            className="rounded p-1 text-red-400 hover:bg-red-950/40 transition"
                            title="Delete contest"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between border-t border-zinc-800/80 bg-zinc-950/60 px-4 py-2.5 text-xs text-zinc-400">
          <span>
            Page <strong className="text-zinc-200">{page}</strong> of{" "}
            <strong className="text-zinc-200">{totalPages}</strong> ({totalCount} total contests)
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

      {/* Create / Edit Contest Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto bg-zinc-900 border-zinc-800 text-zinc-100">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-white flex items-center gap-2">
              <Trophy className="h-4 w-4 text-red-400" />
              {editingId ? "Edit Contest Configuration" : "Schedule New Arena Contest"}
            </DialogTitle>
            <DialogDescription className="text-xs text-zinc-400">
              Configure tournament parameters, schedule, rules, and associate problem challenges.
            </DialogDescription>
          </DialogHeader>

          {formError && (
            <div className="mt-3 rounded border border-red-500/40 bg-red-950/40 p-2.5 text-xs text-red-300 flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
              <span>{formError}</span>
            </div>
          )}

          <form onSubmit={handleSaveContest} className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  Contest Title *
                </label>
                <Input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Weekly Algorithm Arena #42"
                  className="bg-zinc-950 border-zinc-800 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  URL Slug
                </label>
                <Input
                  type="text"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  placeholder="e.g. weekly-arena-42 (auto if blank)"
                  className="bg-zinc-950 border-zinc-800 text-xs text-white font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  Arena Status
                </label>
                <select
                  value={status}
                  onChange={(e: any) => setStatus(e.target.value)}
                  className="w-full rounded-md border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-200 focus:outline-none focus:border-red-500"
                >
                  <option value="registration_open">Registration Open</option>
                  <option value="upcoming">Upcoming</option>
                  <option value="live">● Live</option>
                  <option value="ended">Ended</option>
                  <option value="settled">Settled</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  Start Time *
                </label>
                <Input
                  type="datetime-local"
                  required
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="bg-zinc-950 border-zinc-800 text-xs text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  End Time *
                </label>
                <Input
                  type="datetime-local"
                  required
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="bg-zinc-950 border-zinc-800 text-xs text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">
                Duration (minutes)
              </label>
              <Input
                type="number"
                min={1}
                max={1440}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                className="bg-zinc-950 border-zinc-800 text-xs text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">
                Description
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Tournament overview, rules, and incentives..."
                className="w-full rounded-md border border-zinc-800 bg-zinc-950 p-2 text-xs text-zinc-200 focus:outline-none focus:border-red-500"
              />
            </div>

            {/* Associate Problems Picker */}
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">
                Associated Problems ({selectedProblemIds.length} selected)
              </label>
              <div className="max-h-40 overflow-y-auto rounded-md border border-zinc-800 bg-zinc-950 p-2 space-y-1">
                {availableProblems.length === 0 ? (
                  <div className="text-xs text-zinc-500 py-2 text-center">
                    No problems available in the bank. Create problems first.
                  </div>
                ) : (
                  availableProblems.map((p) => {
                    const isSelected = selectedProblemIds.includes(p._id);
                    return (
                      <div
                        key={p._id}
                        onClick={() => toggleProblemSelection(p._id)}
                        className={`flex items-center justify-between rounded px-2.5 py-1.5 text-xs cursor-pointer transition ${
                          isSelected
                            ? "bg-red-500/20 text-red-200 border border-red-500/30"
                            : "hover:bg-zinc-800 text-zinc-400"
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => {}}
                            className="rounded border-zinc-700 bg-zinc-900 text-red-500"
                          />
                          <span className="font-medium text-zinc-200">{p.title}</span>
                          <span className="font-mono text-[10px] text-zinc-500">({p.difficulty})</span>
                        </div>
                        <span className="text-[10px] text-zinc-500 font-mono">/problems/{p.slug}</span>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <div className="rounded border border-amber-500/30 bg-amber-950/20 p-2.5 text-[11px] text-amber-300 flex items-center gap-2">
              <Info className="h-4 w-4 shrink-0 text-amber-400" />
              <span>
                <strong>Safety Policy Notice:</strong> Real monetary prize pools and payouts remain locked (<code>PAYMENT_ENABLED=false</code>). Contests operate in rating and algorithmic evaluation mode.
              </span>
            </div>

            <DialogFooter className="mt-6 border-t border-zinc-800 pt-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
                className="border-zinc-800 text-xs"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={saving}
                className="bg-red-600 hover:bg-red-500 text-white text-xs font-semibold"
              >
                {saving ? "Saving..." : editingId ? "Update Contest" : "Create Contest"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Contest Inspector Modal */}
      <Dialog open={detailModalOpen} onOpenChange={setDetailModalOpen}>
        <DialogContent className="max-w-xl bg-zinc-900 border-zinc-800 text-zinc-100">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-white flex items-center gap-2">
              <Trophy className="h-4 w-4 text-orange-400" />
              Contest Telemetry: {selectedContest?.title}
            </DialogTitle>
            <DialogDescription className="text-xs text-zinc-400">
              Persisted metadata, participant registrations, and current status.
            </DialogDescription>
          </DialogHeader>

          {selectedContest && (
            <div className="space-y-4 mt-3 text-xs">
              <div className="grid grid-cols-2 gap-2 bg-zinc-950 p-3 rounded border border-zinc-800">
                <div>
                  <span className="text-zinc-500">Status: </span>
                  <span className="font-semibold text-zinc-200">{selectedContest.status}</span>
                </div>
                <div>
                  <span className="text-zinc-500">Duration: </span>
                  <span className="font-semibold text-zinc-200">{selectedContest.durationMinutes} min</span>
                </div>
                <div>
                  <span className="text-zinc-500">Start: </span>
                  <span className="font-mono text-zinc-300">
                    {new Date(selectedContest.startTime).toLocaleString()}
                  </span>
                </div>
                <div>
                  <span className="text-zinc-500">End: </span>
                  <span className="font-mono text-zinc-300">
                    {new Date(selectedContest.endTime).toLocaleString()}
                  </span>
                </div>
              </div>

              <div>
                <h4 className="font-semibold text-zinc-300 mb-1">Description</h4>
                <p className="text-zinc-400 bg-zinc-950 p-2.5 rounded border border-zinc-800">
                  {selectedContest.description}
                </p>
              </div>

              <div>
                <h4 className="font-semibold text-zinc-300 mb-1">
                  Problems ({selectedContest.problemIds?.length || 0})
                </h4>
                <div className="bg-zinc-950 p-2.5 rounded border border-zinc-800 space-y-1">
                  {(!selectedContest.problemIds || selectedContest.problemIds.length === 0) ? (
                    <span className="text-zinc-500 italic">No problems assigned yet.</span>
                  ) : (
                    selectedContest.problemIds.map((p: any, idx: number) => (
                      <div key={idx} className="flex items-center justify-between font-mono text-[11px] text-zinc-300">
                        <span>{idx + 1}. {typeof p === "object" ? p.title : p}</span>
                        {typeof p === "object" && p.difficulty && (
                          <span className="text-zinc-500">{p.difficulty}</span>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <Link
                  href={`/contests/${selectedContest.slug}`}
                  target="_blank"
                  className="text-xs text-orange-400 hover:text-orange-300 flex items-center gap-1"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>Open Public Arena Standings</span>
                </Link>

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
          )}
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteModalOpen} onOpenChange={setDeleteModalOpen}>
        <DialogContent className="max-w-md bg-zinc-900 border-zinc-800 text-zinc-100">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-red-400 flex items-center gap-2">
              <Trash2 className="h-4 w-4" />
              Confirm Contest Deletion
            </DialogTitle>
            <DialogDescription className="text-xs text-zinc-400 mt-2">
              Are you sure you want to delete{" "}
              <strong className="text-white font-semibold">"{contestToDelete?.title}"</strong>?
              This action cannot be undone.
            </DialogDescription>
          </DialogHeader>

          <DialogFooter className="mt-6">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setDeleteModalOpen(false)}
              className="border-zinc-800 text-xs"
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={handleDeleteContest}
              disabled={deleting}
              className="bg-red-600 hover:bg-red-500 text-white text-xs font-semibold"
            >
              {deleting ? "Deleting..." : "Delete Contest"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
