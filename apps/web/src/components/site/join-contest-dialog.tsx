"use client";

import * as React from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  Button,
  Badge,
} from "@skillhill/ui";
import { formatInr, type ContestSummaryDto } from "@skillhill/contracts";
import { ShieldAlert, Trophy, Clock, Users, ArrowRight } from "lucide-react";
import { apiClient } from "@/lib/api-client";

export interface JoinContestDialogProps {
  contest: ContestSummaryDto | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function JoinContestDialog({
  contest,
  open,
  onOpenChange,
}: JoinContestDialogProps) {
  if (!contest) return null;

  const isFree = contest.entryFeePaise === 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-2 mb-1">
            <Badge variant={contest.status === "live" ? "success" : "orange"}>
              {contest.status === "live" ? "Live Contest" : "Upcoming"}
            </Badge>
            {isFree && <Badge variant="info">Free Entry</Badge>}
          </div>
          <DialogTitle>{contest.title}</DialogTitle>
          <DialogDescription>
            Review tournament details and rules before securing your seat.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 my-2">
          {/* Contest Vitals Grid */}
          <div className="grid grid-cols-2 gap-3 rounded-lg border border-zinc-800 bg-zinc-950/60 p-3 text-xs">
            <div className="flex items-center gap-2 text-zinc-300">
              <Clock className="h-4 w-4 text-orange-400" />
              <span>{contest.durationMinutes} Minutes</span>
            </div>
            <div className="flex items-center gap-2 text-zinc-300">
              <Trophy className="h-4 w-4 text-emerald-400" />
              <span>Pool: {formatInr(contest.prizePoolPaise)}</span>
            </div>
            <div className="flex items-center gap-2 text-zinc-300">
              <Users className="h-4 w-4 text-sky-400" />
              <span>{contest.currentParticipants} registered</span>
            </div>
            <div className="flex items-center gap-2 font-semibold text-zinc-100">
              <span>Entry: {isFree ? "FREE" : formatInr(contest.entryFeePaise)}</span>
            </div>
          </div>

          {/* Active Payment Hold Guard Notice (Objective B & Audited Policy) */}
          {!isFree && (
            <div className="rounded-lg border border-amber-800/60 bg-amber-950/30 p-3 text-xs text-amber-300">
              <div className="flex items-center gap-1.5 font-semibold text-amber-200">
                <ShieldAlert className="h-4 w-4 shrink-0" />
                <span>Payment Processing Hold Active</span>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-amber-300/90">
                In compliance with Stage A &amp; B security hold policies, real money checkout is deactivated (<code className="text-amber-200">PAYMENT_ENABLED=false</code>). Free practice contests are fully operational.
              </p>
            </div>
          )}

          <div className="text-xs text-zinc-400 space-y-1">
            <p className="font-semibold text-zinc-300">Rules &amp; Fair Play:</p>
            <ul className="list-disc list-inside space-y-0.5 text-[11px]">
              <li>Submissions are evaluated against public and hidden test cases.</li>
              <li>Ties are broken by least total time penalty.</li>
              <li>Code execution is strictly sandboxed. Plagiarism triggers disqualification.</li>
            </ul>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          <Button
            variant="primary"
            size="sm"
            className="gap-1.5"
            onClick={async () => {
              try {
                await apiClient(`/api/contests/${contest.id}/register`, { method: "POST" });
                onOpenChange(false);
                window.location.href = `/contests/${contest.id}`;
              } catch (err: any) {
                alert(err.message || "Please sign in to join contests.");
              }
            }}
          >
            <span>{isFree ? "Register for Free" : "Join Warmup Mode"}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
