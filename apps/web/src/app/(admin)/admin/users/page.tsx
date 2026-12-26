"use client";

import React, { useEffect, useState, useCallback } from "react";
import { apiClient } from "@/lib/api-client";
import { useAdminAuth } from "@/lib/admin-auth-context";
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
  Users,
  Search,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  UserX,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Eye,
  Lock,
  Calendar,
  CheckCircle,
} from "lucide-react";

interface UserItem {
  _id: string;
  firstName: string;
  lastName: string;
  username?: string;
  email: string;
  role: "user" | "player" | "admin" | "moderator";
  accountStatus: "active" | "flagged" | "banned";
  authProvider: string;
  kycStatus: string;
  isEmailVerified: boolean;
  isPhoneVerified: boolean;
  createdAt: string;
  stats?: {
    submissionCount: number;
    solvedCount: number;
  };
}

export default function AdminUsersPage() {
  const { admin: currentAdmin } = useAdminAuth();
  const [users, setUsers] = useState<UserItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // User Profile Drawer / Modal
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState<UserItem | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Status Modal State
  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [userToModify, setUserToModify] = useState<UserItem | null>(null);
  const [targetStatus, setTargetStatus] = useState<UserItem["accountStatus"]>("active");
  const [statusLoading, setStatusLoading] = useState(false);

  // Role Modal State
  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [targetRole, setTargetRole] = useState<"player" | "admin">("player");
  const [roleLoading, setRoleLoading] = useState(false);

  // Toast
  const [toastMsg, setToastMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const fetchUsers = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (search) params.set("search", search);
      if (roleFilter !== "all") params.set("role", roleFilter);
      if (statusFilter !== "all") params.set("status", statusFilter);
      params.set("page", page.toString());
      params.set("limit", "15");

      const res = await apiClient<{ data: UserItem[]; pagination: { totalPages: number; total: number } }>(
        `/api/admin/users?${params.toString()}`
      );

      const items = (res as any).data || (res as any);
      setUsers(Array.isArray(items) ? items : items?.data || []);
      if ((res as any).pagination) {
        setTotalPages((res as any).pagination.totalPages || 1);
        setTotalCount((res as any).pagination.total || 0);
      }
    } catch (err: any) {
      setToastMsg({ type: "error", text: err.message || "Failed to load users" });
    } finally {
      setLoading(false);
    }
  }, [search, roleFilter, statusFilter, page]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const openUserDetails = async (userId: string) => {
    setDetailLoading(true);
    setDetailModalOpen(true);
    try {
      const res = await apiClient<UserItem>(`/api/admin/users/${userId}`);
      setSelectedUser(res.data);
    } catch (err: any) {
      setToastMsg({ type: "error", text: err.message || "Failed to load user details" });
      setDetailModalOpen(false);
    } finally {
      setDetailLoading(false);
    }
  };

  const openStatusModal = (user: UserItem, newStatus: UserItem["accountStatus"]) => {
    // Self-protection check
    if (currentAdmin && currentAdmin.id === user._id && newStatus === "banned") {
      setToastMsg({
        type: "error",
        text: "Guardrail violation: Administrators cannot ban their own account.",
      });
      return;
    }
    setUserToModify(user);
    setTargetStatus(newStatus);
    setStatusModalOpen(true);
  };

  const handleUpdateStatus = async () => {
    if (!userToModify) return;
    setStatusLoading(true);
    try {
      await apiClient(`/api/admin/users/${userToModify._id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: targetStatus }),
      });
      setToastMsg({
        type: "success",
        text: `Account status for ${userToModify.username || userToModify.email} set to "${targetStatus}".`,
      });
      setStatusModalOpen(false);
      setUserToModify(null);
      fetchUsers();
    } catch (err: any) {
      setToastMsg({ type: "error", text: err.message || "Failed to update status" });
    } finally {
      setStatusLoading(false);
    }
  };

  const openRoleModal = (user: UserItem, newRole: "player" | "admin") => {
    // Self-protection check
    if (currentAdmin && currentAdmin.id === user._id && newRole !== "admin") {
      setToastMsg({
        type: "error",
        text: "Guardrail violation: Administrators cannot revoke their own administrator role.",
      });
      return;
    }
    setUserToModify(user);
    setTargetRole(newRole);
    setRoleModalOpen(true);
  };

  const handleUpdateRole = async () => {
    if (!userToModify) return;
    setRoleLoading(true);
    try {
      await apiClient(`/api/admin/users/${userToModify._id}/role`, {
        method: "PATCH",
        body: JSON.stringify({ role: targetRole }),
      });
      setToastMsg({
        type: "success",
        text: `Role for ${userToModify.username || userToModify.email} updated to "${targetRole}".`,
      });
      setRoleModalOpen(false);
      setUserToModify(null);
      fetchUsers();
    } catch (err: any) {
      setToastMsg({ type: "error", text: err.message || "Failed to update role" });
    } finally {
      setRoleLoading(false);
    }
  };

  const getStatusBadge = (st: UserItem["accountStatus"]) => {
    switch (st) {
      case "active":
        return <Badge variant="success" className="text-[10px]">Active</Badge>;
      case "flagged":
        return <Badge variant="warning" className="text-[10px]">Flagged</Badge>;
      case "banned":
        return <Badge variant="danger" className="text-[10px]">Banned</Badge>;
      default:
        return <Badge variant="secondary" className="text-[10px]">{st}</Badge>;
    }
  };

  const getRoleBadge = (role: string) => {
    switch (role) {
      case "admin":
        return <Badge variant="danger" className="text-[10px] font-bold">Admin</Badge>;
      case "moderator":
        return <Badge variant="warning" className="text-[10px]">Moderator</Badge>;
      default:
        return <Badge variant="secondary" className="text-[10px]">Player</Badge>;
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
            <Users className="h-5 w-5 text-red-400" />
            User Moderation & Access Control
          </h2>
          <p className="text-xs text-zinc-400 mt-0.5">
            Search users, review registration telemetry, modify account status, and assign administrative roles with self-protection safeguards.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={fetchUsers}
            className="border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 text-xs gap-1.5"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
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
              placeholder="Search user by username, email, or name..."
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
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-md border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-300 focus:outline-none focus:border-red-500"
            >
              <option value="all">All Roles</option>
              <option value="player">Player</option>
              <option value="admin">Administrator</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-md border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-300 focus:outline-none focus:border-red-500"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="flagged">Flagged</option>
              <option value="banned">Banned</option>
            </select>
          </div>
        </div>
      </Card>

      {/* Users Data Table */}
      <Card className="border-zinc-800/80 bg-zinc-900/60 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-zinc-800/80 bg-zinc-950/60 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              <tr>
                <th className="px-4 py-3">User & Handle</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">KYC Status</th>
                <th className="px-4 py-3">Joined</th>
                <th className="px-4 py-3 text-right">Moderation Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/50">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-zinc-500">
                    <div className="flex items-center justify-center gap-2">
                      <RefreshCw className="h-4 w-4 animate-spin text-red-500" />
                      <span>Loading user catalog...</span>
                    </div>
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-zinc-500">
                    No users found matching query.
                  </td>
                </tr>
              ) : (
                users.map((u) => {
                  const isCurrentAdmin = currentAdmin && currentAdmin.id === u._id;

                  return (
                    <tr key={u._id} className="hover:bg-zinc-800/30 transition">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-zinc-200 flex items-center gap-1.5">
                          <span>{u.username || `${u.firstName} ${u.lastName}`}</span>
                          {isCurrentAdmin && (
                            <span className="rounded bg-red-500/10 px-1 text-[9px] font-bold text-red-400 border border-red-500/20">
                              YOU
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-zinc-500">
                          {u.firstName} {u.lastName}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-zinc-300">
                        {u.email}
                      </td>
                      <td className="px-4 py-3">{getRoleBadge(u.role)}</td>
                      <td className="px-4 py-3">{getStatusBadge(u.accountStatus)}</td>
                      <td className="px-4 py-3">
                        <span className="text-[11px] uppercase font-mono text-zinc-400">
                          {u.kycStatus || "unsubmitted"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-[11px] text-zinc-400">
                        {new Date(u.createdAt).toLocaleDateString([], {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => openUserDetails(u._id)}
                            className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white transition"
                            title="Inspect user profile & telemetry"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>

                          {/* Status Actions */}
                          {u.accountStatus === "active" ? (
                            <button
                              onClick={() => openStatusModal(u, "banned")}
                              disabled={Boolean(isCurrentAdmin)}
                              className={`rounded p-1 text-red-400 hover:bg-red-950/40 transition ${
                                isCurrentAdmin ? "opacity-30 cursor-not-allowed" : ""
                              }`}
                              title={isCurrentAdmin ? "Cannot ban self" : "Ban account"}
                            >
                              <UserX className="h-3.5 w-3.5" />
                            </button>
                          ) : (
                            <button
                              onClick={() => openStatusModal(u, "active")}
                              className="rounded p-1 text-emerald-400 hover:bg-emerald-950/40 transition"
                              title="Reactivate account"
                            >
                              <UserCheck className="h-3.5 w-3.5" />
                            </button>
                          )}

                          {/* Role Toggle */}
                          {u.role === "admin" ? (
                            <button
                              onClick={() => openRoleModal(u, "player")}
                              disabled={Boolean(isCurrentAdmin)}
                              className={`rounded p-1 text-amber-400 hover:bg-amber-950/40 transition ${
                                isCurrentAdmin ? "opacity-30 cursor-not-allowed" : ""
                              }`}
                              title={isCurrentAdmin ? "Cannot demote self" : "Demote to Player"}
                            >
                              <ShieldAlert className="h-3.5 w-3.5" />
                            </button>
                          ) : (
                            <button
                              onClick={() => openRoleModal(u, "admin")}
                              className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white transition"
                              title="Promote to Administrator"
                            >
                              <ShieldCheck className="h-3.5 w-3.5" />
                            </button>
                          )}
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
            <strong className="text-zinc-200">{totalPages}</strong> ({totalCount} total users)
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

      {/* User Details Modal */}
      <Dialog open={detailModalOpen} onOpenChange={setDetailModalOpen}>
        <DialogContent className="max-w-md bg-zinc-900 border-zinc-800 text-zinc-100">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-white flex items-center gap-2">
              <Users className="h-4 w-4 text-red-400" />
              User Profile & Activity
            </DialogTitle>
            <DialogDescription className="text-xs text-zinc-400">
              Persisted user account metadata and submission performance.
            </DialogDescription>
          </DialogHeader>

          {detailLoading ? (
            <div className="py-12 text-center text-zinc-500 text-xs">
              <RefreshCw className="h-5 w-5 animate-spin mx-auto text-red-400 mb-2" />
              Loading profile details...
            </div>
          ) : selectedUser ? (
            <div className="space-y-4 mt-3 text-xs">
              <div className="bg-zinc-950 p-3 rounded border border-zinc-800 space-y-2">
                <div className="flex justify-between">
                  <span className="text-zinc-500">Name:</span>
                  <span className="font-semibold text-zinc-200">{selectedUser.firstName} {selectedUser.lastName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500">Username:</span>
                  <span className="font-mono text-zinc-200">{selectedUser.username || "—"}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500">Email:</span>
                  <span className="font-mono text-zinc-200">{selectedUser.email}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500">Role:</span>
                  <span>{getRoleBadge(selectedUser.role)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500">Status:</span>
                  <span>{getStatusBadge(selectedUser.accountStatus)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500">KYC Verification:</span>
                  <span className="uppercase font-mono text-zinc-300">{selectedUser.kycStatus}</span>
                </div>
              </div>

              {selectedUser.stats && (
                <div className="grid grid-cols-2 gap-2 bg-zinc-950 p-3 rounded border border-zinc-800 text-center">
                  <div>
                    <div className="text-[10px] text-zinc-500 uppercase">Submissions</div>
                    <div className="text-base font-bold text-zinc-100">{selectedUser.stats.submissionCount}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-zinc-500 uppercase">Solved Problems</div>
                    <div className="text-base font-bold text-emerald-400">{selectedUser.stats.solvedCount}</div>
                  </div>
                </div>
              )}

              <div className="flex justify-end pt-2">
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

      {/* Confirm Status Change Modal */}
      <Dialog open={statusModalOpen} onOpenChange={setStatusModalOpen}>
        <DialogContent className="max-w-md bg-zinc-900 border-zinc-800 text-zinc-100">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-red-400 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4" />
              Confirm Status Change
            </DialogTitle>
            <DialogDescription className="text-xs text-zinc-400 mt-2">
              Are you sure you want to change account status for{" "}
              <strong className="text-white">{userToModify?.username || userToModify?.email}</strong> to{" "}
              <strong className="uppercase text-red-400">{targetStatus}</strong>?
              {targetStatus === "banned" && " This will immediately invalidate existing sessions and prohibit platform access."}
            </DialogDescription>
          </DialogHeader>

          <DialogFooter className="mt-6">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setStatusModalOpen(false)}
              className="border-zinc-800 text-xs"
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={handleUpdateStatus}
              disabled={statusLoading}
              className="bg-red-600 hover:bg-red-500 text-white text-xs font-semibold"
            >
              {statusLoading ? "Updating..." : "Confirm Status Change"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirm Role Change Modal */}
      <Dialog open={roleModalOpen} onOpenChange={setRoleModalOpen}>
        <DialogContent className="max-w-md bg-zinc-900 border-zinc-800 text-zinc-100">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-amber-400 flex items-center gap-2">
              <ShieldAlert className="h-4 w-4" />
              Confirm Role Authorization
            </DialogTitle>
            <DialogDescription className="text-xs text-zinc-400 mt-2">
              Are you sure you want to set role for{" "}
              <strong className="text-white">{userToModify?.username || userToModify?.email}</strong> to{" "}
              <strong className="uppercase text-amber-400">{targetRole}</strong>?
              {targetRole === "admin" && " This grants full administrative permissions to system settings and database records."}
            </DialogDescription>
          </DialogHeader>

          <DialogFooter className="mt-6">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setRoleModalOpen(false)}
              className="border-zinc-800 text-xs"
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={handleUpdateRole}
              disabled={roleLoading}
              className="bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold"
            >
              {roleLoading ? "Updating..." : "Confirm Role Change"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
