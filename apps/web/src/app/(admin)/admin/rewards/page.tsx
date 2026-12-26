"use client";

import React, { useState, useEffect, useCallback } from "react";
import { AdminDashboardShell } from "@/components/admin/admin-dashboard-shell";
import { apiClient } from "@/lib/api-client";
import {
  RewardConfigDto,
  RedemptionRequestDto,
  RewardLedgerEntryDto,
  RewardTierDto,
  RedemptionStatus,
} from "@skillhill/contracts";
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  Badge,
  Button,
} from "@skillhill/ui";
import {
  Coins,
  Settings2,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  History,
  Plus,
  Trash2,
  Eye,
  RefreshCw,
  Search,
  Filter,
  Check,
  CreditCard,
  AlertCircle,
} from "lucide-react";

export default function AdminRewardsPage() {
  const [activeTab, setActiveTab] = useState<"tiers" | "redemptions" | "ledger">("tiers");

  // Config State
  const [config, setConfig] = useState<RewardConfigDto | null>(null);
  const [editingTiers, setEditingTiers] = useState<RewardTierDto[]>([]);
  const [minAccuracy, setMinAccuracy] = useState(85);
  const [minDurationSeconds, setMinDurationSeconds] = useState(15);
  const [maxPointsPerAttempt, setMaxPointsPerAttempt] = useState(50);
  const [maxPointsPerDay, setMaxPointsPerDay] = useState(200);
  const [changeReason, setChangeReason] = useState("");
  const [savingConfig, setSavingConfig] = useState(false);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [configMessage, setConfigMessage] = useState<{ text: string; isError: boolean } | null>(null);

  // Redemptions State
  const [redemptions, setRedemptions] = useState<RedemptionRequestDto[]>([]);
  const [redemptionsStatus, setRedemptionsStatus] = useState<string>("pending");
  const [loadingRedemptions, setLoadingRedemptions] = useState(false);
  const [actionModal, setActionModal] = useState<{
    request: RedemptionRequestDto;
    type: "approve" | "reject" | "payout";
  } | null>(null);
  const [actionInput, setActionInput] = useState("");
  const [actionSubmitting, setActionSubmitting] = useState(false);

  // Ledger State
  const [ledgerEntries, setLedgerEntries] = useState<RewardLedgerEntryDto[]>([]);
  const [loadingLedger, setLoadingLedger] = useState(false);

  // 1. Load active reward configuration
  const loadConfig = useCallback(async () => {
    try {
      const res = await apiClient<RewardConfigDto>("/api/admin/rewards/config");
      if (res.data) {
        setConfig(res.data);
        setEditingTiers(res.data.tiers.map((t) => ({ ...t })));
        setMinAccuracy(res.data.minAccuracy);
        setMinDurationSeconds(res.data.minDurationSeconds);
        setMaxPointsPerAttempt(res.data.maxPointsPerAttempt);
        setMaxPointsPerDay(res.data.maxPointsPerDay);
      }
    } catch (err: any) {
      setConfigMessage({ text: err.message || "Failed to load reward config", isError: true });
    }
  }, []);

  // 2. Load redemptions list
  const loadRedemptions = useCallback(async () => {
    setLoadingRedemptions(true);
    try {
      const query = redemptionsStatus && redemptionsStatus !== "all" ? `?status=${redemptionsStatus}` : "";
      const res = await apiClient<RedemptionRequestDto[]>(`/api/admin/rewards/redemptions${query}`);
      if (res.data) {
        setRedemptions(res.data);
      }
    } catch {
      // Ignored non-fatal
    } finally {
      setLoadingRedemptions(false);
    }
  }, [redemptionsStatus]);

  // 3. Load ledger entries
  const loadLedger = useCallback(async () => {
    setLoadingLedger(true);
    try {
      const res = await apiClient<RewardLedgerEntryDto[]>("/api/admin/rewards/ledger?limit=50");
      if (res.data) {
        setLedgerEntries(res.data);
      }
    } catch {
      // Ignored non-fatal
    } finally {
      setLoadingLedger(false);
    }
  }, []);

  useEffect(() => {
    loadConfig();
  }, [loadConfig]);

  useEffect(() => {
    if (activeTab === "redemptions") loadRedemptions();
    if (activeTab === "ledger") loadLedger();
  }, [activeTab, loadRedemptions, loadLedger]);

  // Tier manipulation helpers
  const handleAddTier = () => {
    setEditingTiers((prev) => [
      ...prev,
      { points: 750, amountPaise: 7500, rupees: 75, isActive: true, label: "Milestone Payout — ₹75" },
    ]);
  };

  const handleRemoveTier = (index: number) => {
    setEditingTiers((prev) => prev.filter((_, i) => i !== index));
  };

  const handleTierChange = (index: number, field: "points" | "rupees" | "isActive" | "label", val: any) => {
    setEditingTiers((prev) => {
      const updated = [...prev];
      if (field === "rupees") {
        const rupeesNum = parseFloat(val) || 0;
        updated[index] = {
          ...updated[index],
          rupees: rupeesNum,
          amountPaise: Math.round(rupeesNum * 100),
        };
      } else if (field === "points") {
        updated[index] = {
          ...updated[index],
          points: parseInt(val, 10) || 0,
        };
      } else {
        updated[index] = {
          ...updated[index],
          [field]: val,
        };
      }
      return updated;
    });
  };

  // Submit new config version
  const handleSaveConfig = async () => {
    setSavingConfig(true);
    setConfigMessage(null);
    try {
      const payload = {
        minAccuracy,
        minDurationSeconds,
        maxPointsPerAttempt,
        maxPointsPerDay,
        pointsMultiplier: 1,
        tiers: editingTiers.map((t) => ({
          points: t.points,
          amountPaise: t.amountPaise,
          isActive: t.isActive,
          label: t.label || `Payout for ${t.points} pts`,
        })),
        changeReason: changeReason || "Admin updated conversion tiers",
      };

      const res = await apiClient<RewardConfigDto>("/api/admin/rewards/config", {
        method: "PUT",
        body: JSON.stringify(payload),
      });

      if (res.data) {
        setConfig(res.data);
        setShowPreviewModal(false);
        setConfigMessage({ text: `Version ${res.data.version} successfully published!`, isError: false });
        setChangeReason("");
      }
    } catch (err: any) {
      setConfigMessage({ text: err.message || "Failed to update configuration", isError: true });
    } finally {
      setSavingConfig(false);
    }
  };

  // Review redemption action
  const handleExecuteAction = async () => {
    if (!actionModal) return;
    setActionSubmitting(true);
    try {
      let body: any = {};
      if (actionModal.type === "approve") {
        body = { action: "approve", adminNotes: actionInput };
      } else if (actionModal.type === "reject") {
        if (!actionInput.trim()) {
          alert("Rejection reason is mandatory.");
          setActionSubmitting(false);
          return;
        }
        body = { action: "reject", rejectionReason: actionInput };
      } else if (actionModal.type === "payout") {
        if (!actionInput.trim()) {
          alert("Transaction reference is mandatory.");
          setActionSubmitting(false);
          return;
        }
        body = { action: "record_payout", payoutReference: actionInput };
      }

      await apiClient(`/api/admin/rewards/redemptions/${actionModal.request.id}`, {
        method: "PATCH",
        body: JSON.stringify(body),
      });

      setActionModal(null);
      setActionInput("");
      loadRedemptions();
    } catch (err: any) {
      alert(err.message || "Failed to execute review action");
    } finally {
      setActionSubmitting(false);
    }
  };

  const getStatusBadge = (status: RedemptionStatus) => {
    switch (status) {
      case "pending":
        return <Badge variant="outline" className="border-amber-500/40 text-amber-400 bg-amber-500/10">Pending Review</Badge>;
      case "approved":
        return <Badge variant="outline" className="border-blue-500/40 text-blue-400 bg-blue-500/10">Approved</Badge>;
      case "paid":
        return <Badge variant="outline" className="border-emerald-500/40 text-emerald-400 bg-emerald-500/10">Paid (External)</Badge>;
      case "rejected":
        return <Badge variant="outline" className="border-rose-500/40 text-rose-400 bg-rose-500/10">Rejected (Refunded)</Badge>;
    }
  };

  return (
    <AdminDashboardShell>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2.5">
              <Coins className="h-6 w-6 text-[#FF5722]" />
              Typing Speed Rewards Management
            </h1>
            <p className="text-sm text-zinc-400">
              Configure points-to-rupees conversion tiers, review redemptions, and inspect immutable points ledgers.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs px-2.5 py-1 rounded bg-zinc-800 text-zinc-300 font-mono">
              Active Rule: v{config?.version ?? 1}
            </span>
            <Badge variant="outline" className="border-orange-500/40 text-orange-400 bg-orange-500/10">
              PAYMENT_ENABLED=false
            </Badge>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-2 border-b border-zinc-800 pb-3">
          <button
            onClick={() => setActiveTab("tiers")}
            className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors flex items-center gap-2 ${
              activeTab === "tiers"
                ? "bg-[#FF5722] text-white"
                : "text-zinc-400 hover:text-white hover:bg-zinc-900"
            }`}
          >
            <Settings2 className="h-4 w-4" />
            Conversion Tiers & Earning Rules
          </button>
          <button
            onClick={() => setActiveTab("redemptions")}
            className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors flex items-center gap-2 ${
              activeTab === "redemptions"
                ? "bg-[#FF5722] text-white"
                : "text-zinc-400 hover:text-white hover:bg-zinc-900"
            }`}
          >
            <CreditCard className="h-4 w-4" />
            Redemption Requests Queue
          </button>
          <button
            onClick={() => setActiveTab("ledger")}
            className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors flex items-center gap-2 ${
              activeTab === "ledger"
                ? "bg-[#FF5722] text-white"
                : "text-zinc-400 hover:text-white hover:bg-zinc-900"
            }`}
          >
            <History className="h-4 w-4" />
            Points Ledger Audit Stream
          </button>
        </div>

        {/* TAB 1: CONVERSION TIERS & EARNING RULES */}
        {activeTab === "tiers" && (
          <div className="space-y-6">
            {configMessage && (
              <div
                className={`p-4 rounded-xl border flex items-center gap-3 text-sm ${
                  configMessage.isError
                    ? "bg-rose-950/40 border-rose-800/80 text-rose-300"
                    : "bg-emerald-950/40 border-emerald-800/80 text-emerald-300"
                }`}
              >
                {configMessage.isError ? (
                  <AlertCircle className="h-5 w-5 shrink-0" />
                ) : (
                  <CheckCircle2 className="h-5 w-5 shrink-0" />
                )}
                <span>{configMessage.text}</span>
              </div>
            )}

            {/* Earning Policy Rules */}
            <Card className="border-zinc-800/80 bg-zinc-900/50">
              <CardHeader>
                <CardTitle className="text-base text-zinc-200">
                  Qualifying Typing-Test Rules & Caps
                </CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-zinc-400">Min Qualifying Accuracy (%)</label>
                  <input
                    type="number"
                    min="50"
                    max="100"
                    value={minAccuracy}
                    onChange={(e) => setMinAccuracy(parseFloat(e.target.value) || 0)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[#FF5722]"
                  />
                  <p className="text-[11px] text-zinc-500">Tests below this accuracy earn 0 points.</p>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-zinc-400">Min Valid Duration (seconds)</label>
                  <input
                    type="number"
                    min="15"
                    max="120"
                    value={minDurationSeconds}
                    onChange={(e) => setMinDurationSeconds(parseInt(e.target.value, 10) || 0)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[#FF5722]"
                  />
                  <p className="text-[11px] text-zinc-500">Short tests below this cutoff earn 0 points.</p>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-zinc-400">Max Points Per Attempt</label>
                  <input
                    type="number"
                    min="1"
                    max="200"
                    value={maxPointsPerAttempt}
                    onChange={(e) => setMaxPointsPerAttempt(parseInt(e.target.value, 10) || 0)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[#FF5722]"
                  />
                  <p className="text-[11px] text-zinc-500">Caps point awards from very fast attempts.</p>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-zinc-400">Max Points Per Account Per Day</label>
                  <input
                    type="number"
                    min="1"
                    max="2000"
                    value={maxPointsPerDay}
                    onChange={(e) => setMaxPointsPerDay(parseInt(e.target.value, 10) || 0)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[#FF5722]"
                  />
                  <p className="text-[11px] text-zinc-500">Total daily limit to prevent farming.</p>
                </div>
              </CardContent>
            </Card>

            {/* Conversion Tiers Table */}
            <Card className="border-zinc-800/80 bg-zinc-900/50">
              <CardHeader className="flex flex-row items-center justify-between pb-3">
                <div>
                  <CardTitle className="text-base text-zinc-200">
                    Points-to-Rupees Conversion Tiers
                  </CardTitle>
                  <p className="text-xs text-zinc-400 mt-1">
                    Defines rupee payout equivalents. Stored in integer paise (100 paise = ₹1.00) to ensure zero floating-point loss.
                  </p>
                </div>
                <Button
                  onClick={handleAddTier}
                  size="sm"
                  className="bg-[#FF5722] hover:bg-[#E64A19] text-white flex items-center gap-1.5"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Tier
                </Button>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="divide-y divide-zinc-800/80">
                  {editingTiers.map((tier, idx) => (
                    <div key={idx} className="py-3 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <label className="relative flex items-center cursor-pointer">
                          <input
                            type="checkbox"
                            checked={tier.isActive}
                            onChange={(e) => handleTierChange(idx, "isActive", e.target.checked)}
                            className="sr-only peer"
                          />
                          <div className="w-9 h-5 bg-zinc-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-zinc-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#FF5722]"></div>
                        </label>
                        <div>
                          <span className={`text-xs font-semibold ${tier.isActive ? "text-emerald-400" : "text-zinc-500"}`}>
                            {tier.isActive ? "ACTIVE" : "INACTIVE"}
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1 max-w-xl">
                        <div>
                          <label className="text-[11px] text-zinc-400 block mb-1">Point Threshold</label>
                          <input
                            type="number"
                            min="10"
                            max="100000"
                            value={tier.points}
                            onChange={(e) => handleTierChange(idx, "points", e.target.value)}
                            className="w-full bg-zinc-950 border border-zinc-800 rounded px-2.5 py-1.5 text-sm text-white"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] text-zinc-400 block mb-1">Rupee Amount (₹)</label>
                          <input
                            type="number"
                            step="0.5"
                            min="1"
                            value={tier.rupees}
                            onChange={(e) => handleTierChange(idx, "rupees", e.target.value)}
                            className="w-full bg-zinc-950 border border-zinc-800 rounded px-2.5 py-1.5 text-sm text-white"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] text-zinc-400 block mb-1">Display Label</label>
                          <input
                            type="text"
                            value={tier.label || ""}
                            onChange={(e) => handleTierChange(idx, "label", e.target.value)}
                            placeholder="Optional label"
                            className="w-full bg-zinc-950 border border-zinc-800 rounded px-2.5 py-1.5 text-sm text-white"
                          />
                        </div>
                      </div>

                      <button
                        onClick={() => handleRemoveTier(idx)}
                        disabled={editingTiers.length <= 1}
                        className="text-zinc-500 hover:text-rose-400 disabled:opacity-30 p-2"
                        title="Delete Tier"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="pt-4 border-t border-zinc-800 flex justify-end">
                  <Button
                    onClick={() => setShowPreviewModal(true)}
                    className="bg-[#FF5722] hover:bg-[#E64A19] text-white flex items-center gap-2"
                  >
                    <Eye className="h-4 w-4" />
                    Preview & Publish New Version
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* TAB 2: REDEMPTION QUEUE */}
        {activeTab === "redemptions" && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="text-xs text-zinc-400">Filter Status:</span>
                {["all", "pending", "approved", "paid", "rejected"].map((st) => (
                  <button
                    key={st}
                    onClick={() => setRedemptionsStatus(st)}
                    className={`text-xs px-3 py-1.5 rounded-lg border font-medium capitalize transition-colors ${
                      redemptionsStatus === st
                        ? "bg-[#FF5722]/20 border-[#FF5722] text-[#FF5722]"
                        : "border-zinc-800 text-zinc-400 hover:bg-zinc-800"
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
              <Button
                onClick={loadRedemptions}
                variant="outline"
                size="sm"
                className="border-zinc-800 text-zinc-300 flex items-center gap-1.5"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingRedemptions ? "animate-spin" : ""}`} />
                Refresh
              </Button>
            </div>

            <div className="overflow-x-auto rounded-xl border border-zinc-800 bg-zinc-900/40">
              <table className="w-full text-left text-xs text-zinc-300">
                <thead className="bg-zinc-950/80 text-[11px] uppercase tracking-wider text-zinc-400 border-b border-zinc-800">
                  <tr>
                    <th className="p-3">Player</th>
                    <th className="p-3">Points</th>
                    <th className="p-3">Reward Value</th>
                    <th className="p-3">Rule Version</th>
                    <th className="p-3">Status</th>
                    <th className="p-3">Requested At</th>
                    <th className="p-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/60 font-mono">
                  {loadingRedemptions ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-zinc-500">
                        Loading requests...
                      </td>
                    </tr>
                  ) : redemptions.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-zinc-500">
                        No redemption requests matching selected filter.
                      </td>
                    </tr>
                  ) : (
                    redemptions.map((req) => (
                      <tr key={req.id} className="hover:bg-zinc-850/40">
                        <td className="p-3 font-sans">
                          <div className="font-semibold text-white">{req.username}</div>
                          <div className="text-[11px] text-zinc-500">{req.userEmail}</div>
                        </td>
                        <td className="p-3 text-amber-400 font-bold">{req.points} pts</td>
                        <td className="p-3 text-emerald-400 font-bold">₹{req.amountRupees}</td>
                        <td className="p-3 text-zinc-400">v{req.ruleVersion}</td>
                        <td className="p-3 font-sans">{getStatusBadge(req.status)}</td>
                        <td className="p-3 text-zinc-400 text-[11px]">
                          {new Date(req.createdAt).toLocaleString()}
                        </td>
                        <td className="p-3 text-right font-sans">
                          {req.status === "pending" && (
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                onClick={() => setActionModal({ request: req, type: "approve" })}
                                className="px-2 py-1 bg-blue-600/20 text-blue-400 border border-blue-500/30 rounded hover:bg-blue-600/30 text-[11px]"
                              >
                                Approve
                              </button>
                              <button
                                onClick={() => setActionModal({ request: req, type: "reject" })}
                                className="px-2 py-1 bg-rose-600/20 text-rose-400 border border-rose-500/30 rounded hover:bg-rose-600/30 text-[11px]"
                              >
                                Reject
                              </button>
                            </div>
                          )}
                          {req.status === "approved" && (
                            <button
                              onClick={() => setActionModal({ request: req, type: "payout" })}
                              className="px-2 py-1 bg-emerald-600/20 text-emerald-400 border border-emerald-500/30 rounded hover:bg-emerald-600/30 text-[11px]"
                            >
                              Record Payout
                            </button>
                          )}
                          {req.status === "rejected" && (
                            <span className="text-[11px] text-rose-400/80 italic">
                              {req.rejectionReason || "Points restored"}
                            </span>
                          )}
                          {req.status === "paid" && (
                            <span className="text-[11px] text-emerald-400/80 font-mono">
                              Ref: {req.payoutReference}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: POINTS LEDGER AUDIT STREAM */}
        {activeTab === "ledger" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-xs text-zinc-400">
                Immutable record of every point credit, debit, and refund.
              </p>
              <Button
                onClick={loadLedger}
                variant="outline"
                size="sm"
                className="border-zinc-800 text-zinc-300 flex items-center gap-1.5"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingLedger ? "animate-spin" : ""}`} />
                Refresh
              </Button>
            </div>

            <div className="overflow-x-auto rounded-xl border border-zinc-800 bg-zinc-900/40">
              <table className="w-full text-left text-xs text-zinc-300">
                <thead className="bg-zinc-950/80 text-[11px] uppercase tracking-wider text-zinc-400 border-b border-zinc-800">
                  <tr>
                    <th className="p-3">User ID</th>
                    <th className="p-3">Type</th>
                    <th className="p-3">Delta</th>
                    <th className="p-3">Balance After</th>
                    <th className="p-3">Rule Version</th>
                    <th className="p-3">Description</th>
                    <th className="p-3">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/60 font-mono">
                  {loadingLedger ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-zinc-500">
                        Loading ledger stream...
                      </td>
                    </tr>
                  ) : ledgerEntries.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-zinc-500">
                        No ledger transactions recorded yet.
                      </td>
                    </tr>
                  ) : (
                    ledgerEntries.map((e) => (
                      <tr key={e.id} className="hover:bg-zinc-850/40">
                        <td className="p-3 text-zinc-400 font-mono text-[11px]">{e.userId}</td>
                        <td className="p-3 font-sans">
                          <span
                            className={`text-[10px] px-2 py-0.5 rounded uppercase font-semibold ${
                              e.type === "earn_typing"
                                ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                                : e.type === "redeem_request"
                                ? "bg-amber-500/20 text-amber-400 border border-amber-500/30"
                                : "bg-purple-500/20 text-purple-400 border border-purple-500/30"
                            }`}
                          >
                            {e.type}
                          </span>
                        </td>
                        <td className={`p-3 font-bold ${e.pointsDelta > 0 ? "text-emerald-400" : "text-rose-400"}`}>
                          {e.pointsDelta > 0 ? `+${e.pointsDelta}` : e.pointsDelta}
                        </td>
                        <td className="p-3 text-zinc-200">{e.balanceAfter} pts</td>
                        <td className="p-3 text-zinc-400">v{e.ruleVersion}</td>
                        <td className="p-3 text-zinc-300 font-sans text-xs">{e.description}</td>
                        <td className="p-3 text-zinc-400 text-[11px]">
                          {new Date(e.createdAt).toLocaleString()}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Preview & Confirmation Modal */}
      {showPreviewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-2xl border border-zinc-800 bg-zinc-950 p-6 shadow-2xl space-y-4">
            <h3 className="text-lg font-bold text-white flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-400" />
              Confirm Rule Version Update
            </h3>
            <p className="text-xs text-zinc-400">
              Publishing will increment the active configuration to <strong>Version {(config?.version ?? 1) + 1}</strong>.
              All future typing tests and redemptions will use these terms. Historical ledger entries and previous redemptions will remain unchanged.
            </p>

            <div className="space-y-2 p-3 bg-zinc-900/60 rounded-xl border border-zinc-800/80 text-xs">
              <div className="flex justify-between py-1 border-b border-zinc-800/50">
                <span className="text-zinc-400">Min Accuracy:</span>
                <span className="text-white font-mono">{minAccuracy}%</span>
              </div>
              <div className="flex justify-between py-1 border-b border-zinc-800/50">
                <span className="text-zinc-400">Min Duration:</span>
                <span className="text-white font-mono">{minDurationSeconds}s</span>
              </div>
              <div className="flex justify-between py-1 border-b border-zinc-800/50">
                <span className="text-zinc-400">Max Points / Attempt:</span>
                <span className="text-white font-mono">{maxPointsPerAttempt}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-zinc-800/50">
                <span className="text-zinc-400">Max Daily Points:</span>
                <span className="text-white font-mono">{maxPointsPerDay}</span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-zinc-400">Active Tiers:</span>
                <span className="text-emerald-400 font-mono">
                  {editingTiers.filter((t) => t.isActive).length} tiers configured
                </span>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs text-zinc-400">Audit Change Reason (Required for staff logs)</label>
              <input
                type="text"
                placeholder="e.g. Adjusted daily caps and added ₹75 reward tier"
                value={changeReason}
                onChange={(e) => setChangeReason(e.target.value)}
                className="w-full bg-zinc-900 border border-zinc-800 rounded px-3 py-2 text-sm text-white"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-zinc-800">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowPreviewModal(false)}
                className="border-zinc-800 text-zinc-300"
              >
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={handleSaveConfig}
                disabled={savingConfig || !changeReason.trim()}
                className="bg-[#FF5722] hover:bg-[#E64A19] text-white"
              >
                {savingConfig ? "Publishing..." : "Confirm & Publish"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Review Action Modal */}
      {actionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-950 p-6 shadow-2xl space-y-4">
            <h3 className="text-lg font-bold text-white capitalize">
              {actionModal.type === "approve"
                ? "Approve Redemption Request"
                : actionModal.type === "reject"
                ? "Reject Request & Refund Points"
                : "Record Manual External Payout"}
            </h3>

            <div className="p-3 bg-zinc-900/60 rounded-xl border border-zinc-800/80 text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-zinc-400">User:</span>
                <span className="text-white font-medium">{actionModal.request.userEmail}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Points to Redeem:</span>
                <span className="text-amber-400 font-mono font-bold">{actionModal.request.points} pts</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Reward Value:</span>
                <span className="text-emerald-400 font-mono font-bold">₹{actionModal.request.amountRupees}</span>
              </div>
            </div>

            {actionModal.type === "reject" && (
              <div className="space-y-1.5">
                <label className="text-xs text-rose-400 font-medium">Rejection Reason (Mandatory):</label>
                <textarea
                  rows={2}
                  value={actionInput}
                  onChange={(e) => setActionInput(e.target.value)}
                  placeholder="e.g. Identity verification pending or duplicate claim detected"
                  className="w-full bg-zinc-900 border border-zinc-800 rounded p-2.5 text-xs text-white"
                />
                <p className="text-[11px] text-zinc-500">
                  {actionModal.request.points} points will be immediately refunded back to the player&apos;s available balance.
                </p>
              </div>
            )}

            {actionModal.type === "payout" && (
              <div className="space-y-1.5">
                <label className="text-xs text-emerald-400 font-medium">
                  External Transaction Reference (Mandatory):
                </label>
                <input
                  type="text"
                  value={actionInput}
                  onChange={(e) => setActionInput(e.target.value)}
                  placeholder="e.g. UTR-4938201948 or UPI Ref"
                  className="w-full bg-zinc-900 border border-zinc-800 rounded px-3 py-2 text-sm text-white"
                />
                <p className="text-[11px] text-amber-500/90">
                  PAYMENT_ENABLED=false: No automated transfer was made. Only confirm if external payment was sent.
                </p>
              </div>
            )}

            {actionModal.type === "approve" && (
              <div className="space-y-1.5">
                <label className="text-xs text-zinc-400">Admin Notes (Optional):</label>
                <input
                  type="text"
                  value={actionInput}
                  onChange={(e) => setActionInput(e.target.value)}
                  placeholder="e.g. Approved for manual batch payout"
                  className="w-full bg-zinc-900 border border-zinc-800 rounded px-3 py-2 text-sm text-white"
                />
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-zinc-800">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setActionModal(null)}
                className="border-zinc-800 text-zinc-300"
              >
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={handleExecuteAction}
                disabled={actionSubmitting}
                className={
                  actionModal.type === "reject"
                    ? "bg-rose-600 hover:bg-rose-700 text-white"
                    : actionModal.type === "payout"
                    ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                    : "bg-blue-600 hover:bg-blue-700 text-white"
                }
              >
                {actionSubmitting ? "Processing..." : "Confirm Action"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </AdminDashboardShell>
  );
}
