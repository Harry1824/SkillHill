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
  Code2,
  Plus,
  Search,
  Filter,
  Edit,
  Trash2,
  Eye,
  CheckCircle,
  AlertCircle,
  Clock,
  Layers,
  ChevronLeft,
  ChevronRight,
  Shield,
  HelpCircle,
  RefreshCw,
} from "lucide-react";

interface TestCase {
  _id?: string;
  input: string;
  expectedOutput: string;
  isSample: boolean;
  explanation?: string;
}

interface ProblemItem {
  _id: string;
  title: string;
  slug: string;
  description: string;
  difficulty: "easy" | "medium" | "hard";
  tags: string[];
  inputFormat: string;
  outputFormat: string;
  constraints: string;
  timeLimitMs: number;
  memoryLimitMb: number;
  testCases?: TestCase[];
  solvedCount: number;
  submissionCount: number;
  isPublished: boolean;
  createdAt: string;
}

export default function AdminProblemsPage() {
  const [problems, setProblems] = useState<ProblemItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [difficultyFilter, setDifficultyFilter] = useState("all");
  const [publishedFilter, setPublishedFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // Form Modal State
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formLoading, setFormLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Form Fields
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [difficulty, setDifficulty] = useState<"easy" | "medium" | "hard">("medium");
  const [tagsInput, setTagsInput] = useState("");
  const [description, setDescription] = useState("");
  const [inputFormat, setInputFormat] = useState("");
  const [outputFormat, setOutputFormat] = useState("");
  const [constraints, setConstraints] = useState("");
  const [timeLimitMs, setTimeLimitMs] = useState(2000);
  const [memoryLimitMb, setMemoryLimitMb] = useState(256);
  const [isPublished, setIsPublished] = useState(true);
  const [testCases, setTestCases] = useState<TestCase[]>([]);
  const [activeTab, setActiveTab] = useState<"details" | "statement" | "testcases" | "preview">("details");

  // Delete Modal State
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [problemToDelete, setProblemToDelete] = useState<ProblemItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Notification Toast
  const [toastMsg, setToastMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const fetchProblems = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (search) params.set("search", search);
      if (difficultyFilter !== "all") params.set("difficulty", difficultyFilter);
      if (publishedFilter !== "all") params.set("isPublished", publishedFilter);
      params.set("page", page.toString());
      params.set("limit", "15");

      const res = await apiClient<{ data: ProblemItem[]; pagination: { totalPages: number; total: number } }>(
        `/api/admin/problems?${params.toString()}`
      );

      const items = (res as any).data || (res as any);
      setProblems(Array.isArray(items) ? items : items?.data || []);
      if ((res as any).pagination) {
        setTotalPages((res as any).pagination.totalPages || 1);
        setTotalCount((res as any).pagination.total || 0);
      }
    } catch (err: any) {
      setToastMsg({ type: "error", text: err.message || "Failed to load problems" });
    } finally {
      setLoading(false);
    }
  }, [search, difficultyFilter, publishedFilter, page]);

  useEffect(() => {
    fetchProblems();
  }, [fetchProblems]);

  const openCreateDialog = () => {
    setEditingId(null);
    setTitle("");
    setSlug("");
    setDifficulty("medium");
    setTagsInput("");
    setDescription("");
    setInputFormat("");
    setOutputFormat("");
    setConstraints("");
    setTimeLimitMs(2000);
    setMemoryLimitMb(256);
    setIsPublished(true);
    setTestCases([
      { input: "1 2", expectedOutput: "3", isSample: true, explanation: "1 + 2 = 3" },
      { input: "10 20", expectedOutput: "30", isSample: false },
    ]);
    setActiveTab("details");
    setFormError(null);
    setDialogOpen(true);
  };

  const openEditDialog = async (prob: ProblemItem) => {
    setEditingId(prob._id);
    setFormLoading(true);
    setFormError(null);
    setActiveTab("details");
    setDialogOpen(true);

    try {
      // Fetch full problem with hidden test cases
      const res = await apiClient<ProblemItem>(`/api/admin/problems/${prob._id}`);
      const data = res.data;
      setTitle(data.title || "");
      setSlug(data.slug || "");
      setDifficulty(data.difficulty || "medium");
      setTagsInput(Array.isArray(data.tags) ? data.tags.join(", ") : "");
      setDescription(data.description || "");
      setInputFormat(data.inputFormat || "");
      setOutputFormat(data.outputFormat || "");
      setConstraints(data.constraints || "");
      setTimeLimitMs(data.timeLimitMs || 2000);
      setMemoryLimitMb(data.memoryLimitMb || 256);
      setIsPublished(data.isPublished !== false);
      setTestCases(Array.isArray(data.testCases) ? data.testCases : []);
    } catch (err: any) {
      setFormError(err.message || "Failed to load problem details");
    } finally {
      setFormLoading(false);
    }
  };

  const handleSaveProblem = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!title.trim()) {
      setFormError("Problem title is required.");
      return;
    }
    if (!description.trim()) {
      setFormError("Problem description statement is required.");
      return;
    }
    if (testCases.length === 0) {
      setFormError("At least one testcase is required for evaluation.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        slug: slug.trim() || undefined,
        difficulty,
        tags: tagsInput
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
        description,
        inputFormat,
        outputFormat,
        constraints,
        timeLimitMs: Number(timeLimitMs) || 2000,
        memoryLimitMb: Number(memoryLimitMb) || 256,
        isPublished,
        testCases,
      };

      if (editingId) {
        await apiClient(`/api/admin/problems/${editingId}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        setToastMsg({ type: "success", text: `Problem "${title}" updated successfully.` });
      } else {
        await apiClient("/api/admin/problems", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setToastMsg({ type: "success", text: `Problem "${title}" created successfully.` });
      }

      setDialogOpen(false);
      fetchProblems();
    } catch (err: any) {
      setFormError(err.message || "Failed to save problem.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteProblem = async () => {
    if (!problemToDelete) return;
    setDeleting(true);
    try {
      await apiClient(`/api/admin/problems/${problemToDelete._id}`, {
        method: "DELETE",
      });
      setToastMsg({ type: "success", text: `Problem "${problemToDelete.title}" deleted.` });
      setDeleteModalOpen(false);
      setProblemToDelete(null);
      fetchProblems();
    } catch (err: any) {
      setToastMsg({ type: "error", text: err.message || "Failed to delete problem." });
    } finally {
      setDeleting(false);
    }
  };

  const addTestCase = (isSample: boolean) => {
    setTestCases([
      ...testCases,
      {
        input: "",
        expectedOutput: "",
        isSample,
        explanation: isSample ? "" : undefined,
      },
    ]);
  };

  const updateTestCase = (index: number, field: keyof TestCase, value: any) => {
    const updated = [...testCases];
    updated[index] = { ...updated[index], [field]: value };
    setTestCases(updated);
  };

  const removeTestCase = (index: number) => {
    setTestCases(testCases.filter((_, idx) => idx !== index));
  };

  const getDifficultyBadge = (diff: string) => {
    switch (diff) {
      case "easy":
        return <Badge variant="success" className="text-[10px]">Easy</Badge>;
      case "medium":
        return <Badge variant="warning" className="text-[10px]">Medium</Badge>;
      case "hard":
        return <Badge variant="danger" className="text-[10px]">Hard</Badge>;
      default:
        return <Badge variant="secondary" className="text-[10px]">{diff}</Badge>;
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

      {/* Header & Controls */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-white flex items-center gap-2">
            <Code2 className="h-5 w-5 text-red-400" />
            Problem & Test-Case Management
          </h2>
          <p className="text-xs text-zinc-400 mt-0.5">
            Create, calibrate and manage problems. Hidden test cases are confidential and stored securely for online evaluation.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={fetchProblems}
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
            <span>New Problem</span>
          </Button>
        </div>
      </div>

      {/* Filters Bar */}
      <Card className="border-zinc-800/80 bg-zinc-900/60 p-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-zinc-500" />
            <Input
              type="text"
              placeholder="Search problem title, slug, or tags..."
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
              value={difficultyFilter}
              onChange={(e) => {
                setDifficultyFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-md border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-300 focus:outline-none focus:border-red-500"
            >
              <option value="all">All Difficulties</option>
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>

            <select
              value={publishedFilter}
              onChange={(e) => {
                setPublishedFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-md border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-300 focus:outline-none focus:border-red-500"
            >
              <option value="all">All Visibility</option>
              <option value="true">Published</option>
              <option value="false">Draft / Hidden</option>
            </select>
          </div>
        </div>
      </Card>

      {/* Problems Data Table */}
      <Card className="border-zinc-800/80 bg-zinc-900/60 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-zinc-800/80 bg-zinc-950/60 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              <tr>
                <th className="px-4 py-3">Title & Slug</th>
                <th className="px-4 py-3">Difficulty</th>
                <th className="px-4 py-3">Tags</th>
                <th className="px-4 py-3">Test Cases</th>
                <th className="px-4 py-3">Limits</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/50">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-zinc-500">
                    <div className="flex items-center justify-center gap-2">
                      <RefreshCw className="h-4 w-4 animate-spin text-red-500" />
                      <span>Loading problem catalog...</span>
                    </div>
                  </td>
                </tr>
              ) : problems.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-zinc-500">
                    No problems found matching the selected filter criteria.
                  </td>
                </tr>
              ) : (
                problems.map((p) => {
                  const sampleCount = (p.testCases || []).filter((tc) => tc.isSample).length;
                  const hiddenCount = (p.testCases || []).filter((tc) => !tc.isSample).length;

                  return (
                    <tr key={p._id} className="hover:bg-zinc-800/30 transition">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-zinc-200">{p.title}</div>
                        <div className="text-[11px] font-mono text-zinc-500">/problems/{p.slug}</div>
                      </td>
                      <td className="px-4 py-3">{getDifficultyBadge(p.difficulty)}</td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1 max-w-xs">
                          {p.tags && p.tags.length > 0 ? (
                            p.tags.slice(0, 3).map((tag) => (
                              <span
                                key={tag}
                                className="rounded bg-zinc-800/60 px-1.5 py-0.5 text-[10px] text-zinc-400 border border-zinc-700/40"
                              >
                                {tag}
                              </span>
                            ))
                          ) : (
                            <span className="text-zinc-600">—</span>
                          )}
                          {p.tags && p.tags.length > 3 && (
                            <span className="text-[10px] text-zinc-500">+{p.tags.length - 3}</span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5 text-[11px]">
                          <span className="text-emerald-400 font-mono font-medium">{sampleCount} Sample</span>
                          <span className="text-zinc-600">/</span>
                          <span className="text-amber-400 font-mono font-medium">{hiddenCount} Hidden</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-zinc-400">
                        {p.timeLimitMs}ms / {p.memoryLimitMb}MB
                      </td>
                      <td className="px-4 py-3">
                        {p.isPublished ? (
                          <Badge variant="success" className="text-[9px]">Published</Badge>
                        ) : (
                          <Badge variant="secondary" className="text-[9px]">Draft</Badge>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <Link
                            href={`/problems/${p.slug}`}
                            target="_blank"
                            className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white transition"
                            title="Preview as player"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </Link>
                          <button
                            onClick={() => openEditDialog(p)}
                            className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white transition"
                            title="Edit problem & test cases"
                          >
                            <Edit className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => {
                              setProblemToDelete(p);
                              setDeleteModalOpen(true);
                            }}
                            className="rounded p-1 text-red-400 hover:bg-red-950/40 transition"
                            title="Delete problem"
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

        {/* Pagination Bar */}
        <div className="flex items-center justify-between border-t border-zinc-800/80 bg-zinc-950/60 px-4 py-2.5 text-xs text-zinc-400">
          <span>
            Showing page <strong className="text-zinc-200">{page}</strong> of{" "}
            <strong className="text-zinc-200">{totalPages}</strong> ({totalCount} total problems)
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

      {/* Create / Edit Problem Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto bg-zinc-900 border-zinc-800 text-zinc-100">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-white flex items-center gap-2">
              <Code2 className="h-4 w-4 text-red-400" />
              {editingId ? "Edit Problem Specification" : "Create New Problem"}
            </DialogTitle>
            <DialogDescription className="text-xs text-zinc-400">
              Configure problem statements, execution resource constraints, sample test cases, and secret judging test sets.
            </DialogDescription>
          </DialogHeader>

          {/* Tab Navigation */}
          <div className="flex border-b border-zinc-800 gap-4 text-xs font-medium">
            <button
              onClick={() => setActiveTab("details")}
              className={`pb-2 border-b-2 transition ${
                activeTab === "details"
                  ? "border-red-500 text-red-400 font-semibold"
                  : "border-transparent text-zinc-400 hover:text-white"
              }`}
            >
              General Settings
            </button>
            <button
              onClick={() => setActiveTab("statement")}
              className={`pb-2 border-b-2 transition ${
                activeTab === "statement"
                  ? "border-red-500 text-red-400 font-semibold"
                  : "border-transparent text-zinc-400 hover:text-white"
              }`}
            >
              Statement & Formats
            </button>
            <button
              onClick={() => setActiveTab("testcases")}
              className={`pb-2 border-b-2 transition ${
                activeTab === "testcases"
                  ? "border-red-500 text-red-400 font-semibold"
                  : "border-transparent text-zinc-400 hover:text-white"
              }`}
            >
              Test Cases ({testCases.length})
            </button>
            <button
              onClick={() => setActiveTab("preview")}
              className={`pb-2 border-b-2 transition ${
                activeTab === "preview"
                  ? "border-red-500 text-red-400 font-semibold"
                  : "border-transparent text-zinc-400 hover:text-white"
              }`}
            >
              Preview
            </button>
          </div>

          {formError && (
            <div className="mt-3 rounded border border-red-500/40 bg-red-950/40 p-2.5 text-xs text-red-300 flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
              <span>{formError}</span>
            </div>
          )}

          {formLoading ? (
            <div className="py-16 text-center text-zinc-500 text-xs">
              <RefreshCw className="h-5 w-5 animate-spin mx-auto text-red-400 mb-2" />
              Loading complete problem and confidential test cases...
            </div>
          ) : (
            <form onSubmit={handleSaveProblem} className="mt-4 space-y-4">
              {/* Tab 1: General Settings */}
              {activeTab === "details" && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-zinc-300 mb-1">
                        Problem Title *
                      </label>
                      <Input
                        type="text"
                        required
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="e.g. Invert Binary Tree"
                        className="bg-zinc-950 border-zinc-800 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-300 mb-1">
                        Slug (URL identifier)
                      </label>
                      <Input
                        type="text"
                        value={slug}
                        onChange={(e) => setSlug(e.target.value)}
                        placeholder="e.g. invert-binary-tree (auto if blank)"
                        className="bg-zinc-950 border-zinc-800 text-xs text-white font-mono"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="block text-xs font-medium text-zinc-300 mb-1">
                        Difficulty
                      </label>
                      <select
                        value={difficulty}
                        onChange={(e: any) => setDifficulty(e.target.value)}
                        className="w-full rounded-md border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-200 focus:outline-none focus:border-red-500"
                      >
                        <option value="easy">Easy</option>
                        <option value="medium">Medium</option>
                        <option value="hard">Hard</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-300 mb-1">
                        Time Limit (ms)
                      </label>
                      <Input
                        type="number"
                        min={100}
                        max={10000}
                        step={100}
                        value={timeLimitMs}
                        onChange={(e) => setTimeLimitMs(Number(e.target.value))}
                        className="bg-zinc-950 border-zinc-800 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-300 mb-1">
                        Memory Limit (MB)
                      </label>
                      <Input
                        type="number"
                        min={16}
                        max={1024}
                        step={16}
                        value={memoryLimitMb}
                        onChange={(e) => setMemoryLimitMb(Number(e.target.value))}
                        className="bg-zinc-950 border-zinc-800 text-xs text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1">
                      Tags (comma-separated)
                    </label>
                    <Input
                      type="text"
                      value={tagsInput}
                      onChange={(e) => setTagsInput(e.target.value)}
                      placeholder="arrays, dynamic-programming, two-pointers"
                      className="bg-zinc-950 border-zinc-800 text-xs text-white"
                    />
                  </div>

                  <div className="pt-2 flex items-center gap-2">
                    <input
                      type="checkbox"
                      id="isPublishedCheck"
                      checked={isPublished}
                      onChange={(e) => setIsPublished(e.target.checked)}
                      className="rounded border-zinc-700 bg-zinc-950 text-red-500 focus:ring-0"
                    />
                    <label htmlFor="isPublishedCheck" className="text-xs text-zinc-300 font-medium cursor-pointer">
                      Publish to public problem catalog (uncheck for private/contest-only draft)
                    </label>
                  </div>
                </div>
              )}

              {/* Tab 2: Statement & Formats */}
              {activeTab === "statement" && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1">
                      Problem Statement Description *
                    </label>
                    <textarea
                      rows={6}
                      required
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Describe the challenge, story context, and requirements..."
                      className="w-full rounded-md border border-zinc-800 bg-zinc-950 p-2.5 text-xs text-zinc-200 focus:border-red-500 focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-zinc-300 mb-1">
                        Input Format
                      </label>
                      <textarea
                        rows={3}
                        value={inputFormat}
                        onChange={(e) => setInputFormat(e.target.value)}
                        placeholder="e.g. The first line contains an integer T..."
                        className="w-full rounded-md border border-zinc-800 bg-zinc-950 p-2.5 text-xs text-zinc-200 focus:border-red-500 focus:outline-none font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-300 mb-1">
                        Output Format
                      </label>
                      <textarea
                        rows={3}
                        value={outputFormat}
                        onChange={(e) => setOutputFormat(e.target.value)}
                        placeholder="e.g. Print the answer for each testcase on a new line..."
                        className="w-full rounded-md border border-zinc-800 bg-zinc-950 p-2.5 text-xs text-zinc-200 focus:border-red-500 focus:outline-none font-mono"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1">
                      Constraints
                    </label>
                    <textarea
                      rows={2}
                      value={constraints}
                      onChange={(e) => setConstraints(e.target.value)}
                      placeholder="e.g. 1 <= N <= 10^5, -10^9 <= A[i] <= 10^9"
                      className="w-full rounded-md border border-zinc-800 bg-zinc-950 p-2.5 text-xs text-zinc-200 focus:border-red-500 focus:outline-none font-mono"
                    />
                  </div>
                </div>
              )}

              {/* Tab 3: Test Cases */}
              {activeTab === "testcases" && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="text-xs text-zinc-400">
                      Configure public sample cases and confidential judging cases.
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => addTestCase(true)}
                        className="border-zinc-800 bg-zinc-950 text-emerald-400 hover:text-emerald-300 text-xs gap-1"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Add Sample Case</span>
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => addTestCase(false)}
                        className="border-zinc-800 bg-zinc-950 text-amber-400 hover:text-amber-300 text-xs gap-1"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Add Hidden Case</span>
                      </Button>
                    </div>
                  </div>

                  {testCases.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-zinc-800 p-8 text-center text-xs text-zinc-500">
                      No test cases created yet. Click above to add sample or hidden cases.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {testCases.map((tc, idx) => (
                        <div
                          key={idx}
                          className={`rounded-lg border p-3 ${
                            tc.isSample
                              ? "border-emerald-500/30 bg-emerald-950/10"
                              : "border-amber-500/30 bg-amber-950/10"
                          }`}
                        >
                          <div className="flex items-center justify-between mb-2">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-xs font-bold text-zinc-300">
                                Case #{idx + 1}
                              </span>
                              {tc.isSample ? (
                                <Badge variant="success" className="text-[9px]">
                                  Sample (Public)
                                </Badge>
                              ) : (
                                <Badge variant="warning" className="text-[9px]">
                                  Hidden (Confidential)
                                </Badge>
                              )}
                            </div>
                            <div className="flex items-center gap-2">
                              <label className="text-[11px] text-zinc-400 flex items-center gap-1 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={tc.isSample}
                                  onChange={(e) => updateTestCase(idx, "isSample", e.target.checked)}
                                  className="rounded border-zinc-700 bg-zinc-950 text-emerald-500"
                                />
                                <span>Is Sample</span>
                              </label>
                              <button
                                type="button"
                                onClick={() => removeTestCase(idx)}
                                className="text-zinc-500 hover:text-red-400 p-1"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            <div>
                              <label className="block text-[10px] font-mono uppercase text-zinc-400 mb-0.5">
                                Standard Input
                              </label>
                              <textarea
                                rows={2}
                                required
                                value={tc.input}
                                onChange={(e) => updateTestCase(idx, "input", e.target.value)}
                                placeholder="stdin content..."
                                className="w-full rounded border border-zinc-800 bg-zinc-950 p-1.5 font-mono text-xs text-zinc-200 focus:outline-none focus:border-red-500"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-mono uppercase text-zinc-400 mb-0.5">
                                Expected Output
                              </label>
                              <textarea
                                rows={2}
                                required
                                value={tc.expectedOutput}
                                onChange={(e) => updateTestCase(idx, "expectedOutput", e.target.value)}
                                placeholder="stdout content..."
                                className="w-full rounded border border-zinc-800 bg-zinc-950 p-1.5 font-mono text-xs text-zinc-200 focus:outline-none focus:border-red-500"
                              />
                            </div>
                          </div>

                          {tc.isSample && (
                            <div className="mt-2">
                              <label className="block text-[10px] font-mono uppercase text-zinc-400 mb-0.5">
                                Explanation (Shown to players in problem statement)
                              </label>
                              <Input
                                type="text"
                                value={tc.explanation || ""}
                                onChange={(e) => updateTestCase(idx, "explanation", e.target.value)}
                                placeholder="e.g. Because nums[0] + nums[1] == 9, we return [0, 1]."
                                className="bg-zinc-950 border-zinc-800 text-xs text-white"
                              />
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Tab 4: Preview */}
              {activeTab === "preview" && (
                <div className="space-y-4 rounded-lg border border-zinc-800 bg-zinc-950/80 p-4">
                  <div>
                    <h3 className="text-lg font-bold text-white">{title || "Untitled Problem"}</h3>
                    <div className="mt-1 flex items-center gap-2">
                      {getDifficultyBadge(difficulty)}
                      <span className="text-xs text-zinc-500">•</span>
                      <span className="font-mono text-xs text-zinc-400">{timeLimitMs}ms limit</span>
                      <span className="text-xs text-zinc-500">•</span>
                      <span className="font-mono text-xs text-zinc-400">{memoryLimitMb}MB limit</span>
                    </div>
                  </div>

                  <div>
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-1">
                      Description
                    </h4>
                    <div className="whitespace-pre-wrap text-xs text-zinc-300 leading-relaxed bg-zinc-900/40 p-3 rounded">
                      {description || "No statement text provided yet."}
                    </div>
                  </div>

                  {inputFormat && (
                    <div>
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-1">
                        Input Format
                      </h4>
                      <div className="font-mono text-xs text-zinc-300 bg-zinc-900/40 p-2.5 rounded">
                        {inputFormat}
                      </div>
                    </div>
                  )}

                  {outputFormat && (
                    <div>
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-1">
                        Output Format
                      </h4>
                      <div className="font-mono text-xs text-zinc-300 bg-zinc-900/40 p-2.5 rounded">
                        {outputFormat}
                      </div>
                    </div>
                  )}

                  {constraints && (
                    <div>
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-1">
                        Constraints
                      </h4>
                      <div className="font-mono text-xs text-zinc-300 bg-zinc-900/40 p-2.5 rounded">
                        {constraints}
                      </div>
                    </div>
                  )}

                  <div>
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-2">
                      Sample Test Cases (Visible in player editor)
                    </h4>
                    {testCases.filter((tc) => tc.isSample).length === 0 ? (
                      <div className="text-xs text-zinc-500 italic">No public sample test cases configured.</div>
                    ) : (
                      <div className="space-y-2">
                        {testCases
                          .filter((tc) => tc.isSample)
                          .map((tc, idx) => (
                            <div key={idx} className="rounded border border-zinc-800 bg-zinc-900 p-2.5 text-xs">
                              <div className="grid grid-cols-2 gap-2">
                                <div>
                                  <span className="text-[10px] uppercase text-zinc-500">Sample Input {idx + 1}</span>
                                  <pre className="mt-1 font-mono text-[11px] text-zinc-200 bg-zinc-950 p-1.5 rounded">
                                    {tc.input}
                                  </pre>
                                </div>
                                <div>
                                  <span className="text-[10px] uppercase text-zinc-500">Sample Output {idx + 1}</span>
                                  <pre className="mt-1 font-mono text-[11px] text-zinc-200 bg-zinc-950 p-1.5 rounded">
                                    {tc.expectedOutput}
                                  </pre>
                                </div>
                              </div>
                              {tc.explanation && (
                                <div className="mt-2 text-[11px] text-zinc-400">
                                  <strong>Explanation: </strong> {tc.explanation}
                                </div>
                              )}
                            </div>
                          ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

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
                  {saving ? "Saving Problem..." : editingId ? "Update Problem" : "Create Problem"}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteModalOpen} onOpenChange={setDeleteModalOpen}>
        <DialogContent className="max-w-md bg-zinc-900 border-zinc-800 text-zinc-100">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-red-400 flex items-center gap-2">
              <Trash2 className="h-4 w-4" />
              Confirm Problem Deletion
            </DialogTitle>
            <DialogDescription className="text-xs text-zinc-400 mt-2">
              Are you sure you want to permanently delete{" "}
              <strong className="text-white font-semibold">"{problemToDelete?.title}"</strong>?
              This action is irreversibly recorded in the administrative audit logs.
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
              onClick={handleDeleteProblem}
              disabled={deleting}
              className="bg-red-600 hover:bg-red-500 text-white text-xs font-semibold"
            >
              {deleting ? "Deleting..." : "Permanently Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
