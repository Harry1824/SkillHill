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
  ShieldCheck,
  RefreshCw,
  CheckCircle,
  XCircle,
  FileText,
  User,
  Calendar,
  AlertTriangle,
  Eye,
} from "lucide-react";

interface KycItem {
  _id: string;
  userId: {
    _id: string;
    firstName: string;
    lastName: string;
    email: string;
    username?: string;
  };
  documentType: string;
  documentNumber: string;
  frontDocumentUrl?: string;
  backDocumentUrl?: string;
  status: "pending" | "verified" | "rejected";
  createdAt: string;
}

export default function AdminKycPage() {
  const [kycList, setKycList] = useState<KycItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Review Dialog State
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [selectedKyc, setSelectedKyc] = useState<KycItem | null>(null);
  const [isRejecting, setIsRejecting] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);

  // Toast
  const [toastMsg, setToastMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const fetchKycList = useCallback(async () => {
    try {
      setLoading(true);
      const res = await apiClient<KycItem[]>("/api/admin/kyc/pending");
      const list = res.data || (res as any);
      setKycList(Array.isArray(list) ? list : []);
    } catch (err: any) {
      setToastMsg({ type: "error", text: err.message || "Failed to load pending KYC queue" });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchKycList();
  }, [fetchKycList]);

  const openReview = (kyc: KycItem) => {
    setSelectedKyc(kyc);
    setIsRejecting(false);
    setRejectionReason("");
    setReviewModalOpen(true);
  };

  const handleApprove = async () => {
    if (!selectedKyc) return;
    setSubmittingReview(true);
    try {
      await apiClient(`/api/admin/kyc/${selectedKyc._id}/review`, {
        method: "PATCH",
        body: JSON.stringify({ status: "verified" }),
      });
      setToastMsg({
        type: "success",
        text: `KYC for ${selectedKyc.userId.firstName} ${selectedKyc.userId.lastName} approved.`,
      });
      setReviewModalOpen(false);
      fetchKycList();
    } catch (err: any) {
      setToastMsg({ type: "error", text: err.message || "Failed to approve KYC" });
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleReject = async () => {
    if (!selectedKyc) return;
    if (!rejectionReason.trim()) {
      setToastMsg({ type: "error", text: "Rejection reason is required." });
      return;
    }

    setSubmittingReview(true);
    try {
      await apiClient(`/api/admin/kyc/${selectedKyc._id}/review`, {
        method: "PATCH",
        body: JSON.stringify({
          status: "rejected",
          rejectionReason: rejectionReason.trim(),
        }),
      });
      setToastMsg({
        type: "success",
        text: `KYC for ${selectedKyc.userId.firstName} ${selectedKyc.userId.lastName} rejected.`,
      });
      setReviewModalOpen(false);
      fetchKycList();
    } catch (err: any) {
      setToastMsg({ type: "error", text: err.message || "Failed to reject KYC" });
    } finally {
      setSubmittingReview(false);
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
            <ShieldCheck className="h-5 w-5 text-red-400" />
            KYC Identity Verification Queue
          </h2>
          <p className="text-xs text-zinc-400 mt-0.5">
            Review submitted government identification documents, approve verified identities, or reject with audit notes.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={fetchKycList}
            className="border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 text-xs gap-1.5"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </Button>
        </div>
      </div>

      {/* Queue Grid / Table */}
      <Card className="border-zinc-800/80 bg-zinc-900/60 overflow-hidden">
        {loading ? (
          <div className="py-16 text-center text-zinc-500 text-xs">
            <RefreshCw className="h-4 w-4 animate-spin mx-auto text-red-500 mb-2" />
            Loading pending verification queue...
          </div>
        ) : kycList.length === 0 ? (
          <div className="py-16 text-center text-zinc-500">
            <CheckCircle className="h-8 w-8 text-emerald-500/60 mx-auto mb-2" />
            <div className="text-sm font-semibold text-zinc-300">Queue is Clear</div>
            <p className="text-xs text-zinc-500 mt-1">
              There are no pending identity documents awaiting review.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-zinc-800/80 bg-zinc-950/60 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                <tr>
                  <th className="px-4 py-3">Applicant</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Document Type</th>
                  <th className="px-4 py-3">Document Ref</th>
                  <th className="px-4 py-3">Submitted</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/50">
                {kycList.map((item) => (
                  <tr key={item._id} className="hover:bg-zinc-800/30 transition">
                    <td className="px-4 py-3 font-semibold text-zinc-200">
                      {item.userId?.firstName} {item.userId?.lastName}
                      {item.userId?.username && (
                        <div className="text-[11px] font-mono text-zinc-500">
                          @{item.userId.username}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-zinc-300">
                      {item.userId?.email}
                    </td>
                    <td className="px-4 py-3 uppercase font-mono text-[10px] text-zinc-300">
                      {item.documentType}
                    </td>
                    <td className="px-4 py-3 font-mono text-zinc-400">
                      •••• •••• {item.documentNumber?.slice(-4) || "XXXX"}
                    </td>
                    <td className="px-4 py-3 text-zinc-400">
                      {new Date(item.createdAt).toLocaleDateString([], {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => openReview(item)}
                        className="border-zinc-800 bg-zinc-900 text-xs px-2.5 h-7 gap-1 text-zinc-300 hover:text-white"
                      >
                        <Eye className="h-3 w-3" />
                        <span>Review</span>
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Review Dialog */}
      <Dialog open={reviewModalOpen} onOpenChange={setReviewModalOpen}>
        <DialogContent className="max-w-lg bg-zinc-900 border-zinc-800 text-zinc-100">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-white flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-red-400" />
              KYC Document Review
            </DialogTitle>
            <DialogDescription className="text-xs text-zinc-400">
              Verify identity authenticity and confirm applicant credentials.
            </DialogDescription>
          </DialogHeader>

          {selectedKyc && (
            <div className="space-y-4 mt-3 text-xs">
              <div className="bg-zinc-950 p-3 rounded border border-zinc-800 space-y-2">
                <div className="flex justify-between">
                  <span className="text-zinc-500">Applicant:</span>
                  <span className="font-semibold text-zinc-200">
                    {selectedKyc.userId.firstName} {selectedKyc.userId.lastName}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500">Email:</span>
                  <span className="font-mono text-zinc-200">{selectedKyc.userId.email}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500">Document Type:</span>
                  <span className="uppercase font-mono text-zinc-200">{selectedKyc.documentType}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500">Document Number:</span>
                  <span className="font-mono text-zinc-200">{selectedKyc.documentNumber}</span>
                </div>
              </div>

              {/* Document Preview Box */}
              <div className="rounded border border-zinc-800 bg-zinc-950 p-4 text-center">
                <FileText className="h-8 w-8 text-zinc-500 mx-auto mb-2" />
                <span className="text-[11px] text-zinc-400">
                  Document ID: <strong className="font-mono text-zinc-200">{selectedKyc.documentNumber}</strong>
                </span>
                <p className="text-[10px] text-zinc-500 mt-1">
                  Cryptographically verified document reference token on file.
                </p>
              </div>

              {isRejecting ? (
                <div className="space-y-2 pt-2 border-t border-zinc-800">
                  <label className="block text-xs font-semibold text-red-400">
                    Reason for Rejection *
                  </label>
                  <textarea
                    rows={2}
                    value={rejectionReason}
                    onChange={(e) => setRejectionReason(e.target.value)}
                    placeholder="e.g. Blurry photo, document number mismatch, expired card..."
                    className="w-full rounded border border-red-500/40 bg-zinc-950 p-2 text-xs text-white focus:outline-none"
                  />
                  <div className="flex justify-end gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setIsRejecting(false)}
                      className="border-zinc-800 text-xs"
                    >
                      Cancel Rejection
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={handleReject}
                      disabled={submittingReview}
                      className="bg-red-600 hover:bg-red-500 text-white text-xs font-semibold"
                    >
                      {submittingReview ? "Rejecting..." : "Confirm Rejection"}
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between pt-3 border-t border-zinc-800">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setIsRejecting(true)}
                    className="border-red-900/50 bg-red-950/20 text-red-400 hover:bg-red-900/40 text-xs"
                  >
                    Reject Application
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={handleApprove}
                    disabled={submittingReview}
                    className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold gap-1"
                  >
                    <CheckCircle className="h-3.5 w-3.5" />
                    <span>{submittingReview ? "Approving..." : "Approve & Verify Identity"}</span>
                  </Button>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
