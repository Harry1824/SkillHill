"use client";

import * as React from "react";
import { Marquee, Badge } from "@skillhill/ui";
import { apiClient } from "@/lib/api-client";

interface RecentWinner {
  id: string;
  username: string;
  contestTitle: string;
  prizeAmount: string;
  rank: number;
  date?: string;
}

function WinnerItem({ rank, username, contestTitle, prizeAmount }: RecentWinner) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-900/60 px-4 py-3 shadow-sm transition-colors hover:border-zinc-700">
      <Badge variant="orange" className="font-bold text-[11px] px-2 py-0.5">
        #{rank}
      </Badge>
      <div className="flex flex-col">
        <span className="text-sm font-semibold text-zinc-100">{username}</span>
        <span className="text-[11px] text-zinc-400">{contestTitle}</span>
      </div>
      <Badge variant="success" className="font-bold tabular-nums ml-2">
        {prizeAmount}
      </Badge>
    </div>
  );
}

export function WinnersMarquee() {
  const [winners, setWinners] = React.useState<RecentWinner[]>([]);

  React.useEffect(() => {
    apiClient<RecentWinner[]>("/api/prizes/recent")
      .then((res) => {
        if (res.data && res.data.length > 0) {
          setWinners(res.data);
        }
      })
      .catch(() => {});
  }, []);

  if (winners.length === 0) {
    return null;
  }

  return (
    <section className="border-y border-zinc-900 bg-zinc-950/50 py-12">
      <div className="mx-auto max-w-7xl px-4 text-center sm:px-6 mb-8">
        <span className="text-xs font-semibold uppercase tracking-wider text-orange-400">
          Wall of Fame
        </span>
        <h2 className="mt-1 text-2xl font-bold tracking-tight text-zinc-100 sm:text-3xl">
          Recent Tournament Leaders
        </h2>
        <p className="mt-2 text-sm text-zinc-400">
          Rankings and scores are verified and credited automatically the moment a contest settles.
        </p>
      </div>

      <Marquee speedSeconds={30} pauseOnHover>
        {winners.map((winner) => (
          <WinnerItem key={winner.id} {...winner} />
        ))}
      </Marquee>
    </section>
  );
}
