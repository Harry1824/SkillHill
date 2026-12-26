import * as React from "react";
import Link from "next/link";
import { Card, CardHeader, CardTitle, CardContent, CardFooter, Badge, Button } from "@skillhill/ui";
import { formatInr, type ContestSummaryDto } from "@skillhill/contracts";
import { Clock, Trophy, Users, ArrowRight } from "lucide-react";

export interface ContestCardProps {
  contest: ContestSummaryDto;
  onJoinClick?: (contest: ContestSummaryDto) => void;
}

export function ContestCard({ contest, onJoinClick }: ContestCardProps) {
  const isLive = contest.status === "live";
  const isEnded = contest.status === "ended";
  const isFree = contest.entryFeePaise === 0;

  return (
    <Card className="flex flex-col justify-between motion-card animate-fade-in-up bg-zinc-900/60 shadow-sm">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2 mb-2">
          {isLive ? (
            <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-950/70 border border-emerald-800/60 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-400">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
              </span>
              <span>LIVE NOW</span>
            </div>
          ) : isEnded ? (
            <div className="inline-flex items-center gap-1.5 rounded-full bg-purple-950/70 border border-purple-800/60 px-2.5 py-0.5 text-[11px] font-semibold text-purple-400">
              <span>Virtual &amp; Upsolve</span>
            </div>
          ) : (
            <Badge variant="orange" className="text-[10px]">
              Upcoming
            </Badge>
          )}

          <Badge variant={isFree ? "info" : "outline"} className="text-[10px] tabular-nums font-semibold">
            {isEnded ? "Past Official" : isFree ? "FREE ENTRY" : `Fee: ${formatInr(contest.entryFeePaise)}`}
          </Badge>
        </div>

        <CardTitle className="text-base text-zinc-100 line-clamp-1">
          {contest.title}
        </CardTitle>
      </CardHeader>

      <CardContent className="py-2 text-xs text-zinc-400 space-y-2">
        <div className="grid grid-cols-2 gap-2 rounded-lg bg-zinc-950/40 p-2.5 border border-zinc-800/60">
          <div className="flex items-center gap-1.5 text-zinc-300">
            <Trophy className="h-3.5 w-3.5 text-orange-400 shrink-0" />
            <span className="tabular-nums font-medium text-emerald-400">
              {formatInr(contest.prizePoolPaise)}
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-zinc-400">
            <Clock className="h-3.5 w-3.5 shrink-0" />
            <span>{contest.durationMinutes}m</span>
          </div>
        </div>

        <div className="flex items-center justify-between text-[11px] text-zinc-500 pt-1">
          <div className="flex items-center gap-1">
            <Users className="h-3 w-3" />
            <span>{contest.currentParticipants} registered</span>
          </div>
          {contest.maxParticipants && (
            <span>Max: {contest.maxParticipants}</span>
          )}
        </div>
      </CardContent>

      <CardFooter className="pt-3">
        {isEnded ? (
          <Link href={`/contests/${contest.id}`} className="w-full">
            <Button
              variant="outline"
              size="sm"
              className="w-full gap-1.5 font-medium motion-press border-purple-500/40 text-purple-300 hover:bg-purple-950/40"
            >
              <span>Virtual / Upsolve</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        ) : (
          <Button
            variant={isLive ? "primary" : "outline"}
            size="sm"
            className="w-full gap-1.5 font-medium motion-press"
            onClick={() => onJoinClick?.(contest)}
          >
            <span>{isLive ? "Enter Arena" : "Join Contest"}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        )}
      </CardFooter>
    </Card>
  );
}

