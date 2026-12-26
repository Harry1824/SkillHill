"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { apiClient } from "@/lib/api-client";
import { Card, Badge, Button, EmptyState, UserAvatar } from "@skillhill/ui";
import { Trophy, Shield, Award, Medal, Users, ArrowUpRight, Flame } from "lucide-react";
import {
  DIVISION_THRESHOLDS,
  type RatingLeaderboardEntryDto,
  type DivisionTier,
} from "@skillhill/contracts";

export default function LeaderboardPage() {
  const [entries, setEntries] = useState<RatingLeaderboardEntryDto[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [selectedTier, setSelectedTier] = useState<string>("all");

  useEffect(() => {
    setLoading(true);
    apiClient<{ data: RatingLeaderboardEntryDto[]; total: number }>("/api/rating/leaderboard?limit=100")
      .then((res) => {
        setEntries((res as any).data || []);
        setTotal((res as any).total || 0);
        setErrorMsg(null);
      })
      .catch((err) => {
        setErrorMsg(err.message || "Failed to load rating standings");
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  const filteredEntries = entries.filter((e) => {
    if (selectedTier === "all") return true;
    return e.division === selectedTier;
  });

  return (
    <div className="py-10 sm:py-16">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        {/* Header */}
        <div className="mb-8">
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-orange-950/60 border border-orange-500/30 text-orange-400 text-xs font-semibold uppercase tracking-wider mb-2">
            <Trophy className="h-3.5 w-3.5" />
            Competitive Arena Standings
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-zinc-100 sm:text-4xl">
            Skill Hill Rating Leaderboard
          </h1>
          <p className="mt-2 text-sm text-zinc-400 max-w-3xl leading-relaxed">
            Skill Hill Competitive Rating is calculated authoritatively using an idempotent Pairwise Elo algorithm
            following official contest finalization. Competitive rating measures tournament performance and is strictly
            independent from typing test reward points and cash prize wallets.
          </p>
        </div>

        {/* Division Tiers Reference Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mb-8">
          {(Object.entries(DIVISION_THRESHOLDS) as [DivisionTier, typeof DIVISION_THRESHOLDS[DivisionTier]][]).map(
            ([tier, info]) => {
              const count = entries.filter((e) => e.division === tier).length;
              return (
                <div
                  key={tier}
                  onClick={() => setSelectedTier(selectedTier === tier ? "all" : tier)}
                  className={`cursor-pointer rounded-xl border p-3 transition-all ${
                    info.color
                  } ${
                    selectedTier === tier ? "ring-2 ring-orange-500 scale-[1.02]" : "hover:brightness-110"
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-bold mb-1">
                    <span>{info.label}</span>
                    <Shield className="h-3.5 w-3.5" />
                  </div>
                  <div className="text-[11px] font-mono opacity-80">
                    {tier === "Elite"
                      ? "2100+ Rating"
                      : `${info.min} - ${info.max} Rating`}
                  </div>
                  <div className="mt-2 text-[10px] text-zinc-400 font-mono">
                    {count} active {count === 1 ? "player" : "players"}
                  </div>
                </div>
              );
            }
          )}
        </div>

        {/* Filter Toolbar */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mb-6">
          <div className="flex items-center gap-2 overflow-x-auto scrollbar-none w-full sm:w-auto pb-1 sm:pb-0">
            <span className="text-xs font-semibold text-zinc-500 mr-1 uppercase font-mono shrink-0">Division:</span>
            {["all", "Elite", "Expert", "Advanced", "Intermediate", "Beginner"].map((tier) => (
              <button
                key={tier}
                type="button"
                onClick={() => setSelectedTier(tier)}
                className={`rounded-lg px-3 py-1 text-xs font-medium capitalize transition-colors shrink-0 ${
                  selectedTier === tier
                    ? "bg-zinc-800 text-orange-400 border border-zinc-700 shadow-sm"
                    : "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900"
                }`}
              >
                {tier}
              </button>
            ))}
          </div>

          <div className="text-xs font-mono text-zinc-400">
            Showing {filteredEntries.length} of {total} rated participants
          </div>
        </div>

        {/* Standings Table */}
        <Card className="border-zinc-800 bg-zinc-900/60 overflow-hidden">
          {loading ? (
            <div className="flex items-center justify-center py-20">
              <div className="h-8 w-8 animate-spin rounded-full border-2 border-orange-500 border-t-transparent" />
            </div>
          ) : errorMsg ? (
            <div className="p-8 text-center text-xs text-red-400">
              <p>{errorMsg}</p>
            </div>
          ) : filteredEntries.length === 0 ? (
            <div className="p-12">
              <EmptyState
                title="No rated participants found"
                description={
                  selectedTier !== "all"
                    ? `No players are currently in the ${selectedTier} division. Compete in official rated contests to establish or update division ranking!`
                    : "Official rated tournaments have not yet completed. Participate in an upcoming official contest to earn your initial rating!"
                }
                action={
                  <Link href="/contests">
                    <Button variant="primary" size="sm" className="mt-4">
                      Browse Upcoming Contests
                    </Button>
                  </Link>
                }
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-zinc-800 bg-zinc-950/60 font-mono text-[11px] text-zinc-500 uppercase tracking-wider">
                    <th className="py-3.5 px-4 w-16 text-center">Rank</th>
                    <th className="py-3.5 px-4">Player</th>
                    <th className="py-3.5 px-4">Division</th>
                    <th className="py-3.5 px-4 text-right">Rating</th>
                    <th className="py-3.5 px-4 text-right">Rated Contests</th>
                    <th className="py-3.5 px-4 text-center w-24">Profile</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/60 font-mono">
                  {filteredEntries.map((player) => {
                    const tierInfo = DIVISION_THRESHOLDS[player.division] || DIVISION_THRESHOLDS.Beginner;
                    const isTop3 = player.rank <= 3;
                    return (
                      <tr
                        key={player.userId}
                        className="transition-colors hover:bg-zinc-800/30 group"
                      >
                        {/* Rank */}
                        <td className="py-3.5 px-4 text-center">
                          {player.rank === 1 ? (
                            <span className="inline-flex items-center justify-center h-6 w-6 rounded-full bg-amber-500/20 text-amber-400 font-bold text-xs border border-amber-500/40">
                              1
                            </span>
                          ) : player.rank === 2 ? (
                            <span className="inline-flex items-center justify-center h-6 w-6 rounded-full bg-zinc-300/20 text-zinc-300 font-bold text-xs border border-zinc-400/40">
                              2
                            </span>
                          ) : player.rank === 3 ? (
                            <span className="inline-flex items-center justify-center h-6 w-6 rounded-full bg-amber-800/20 text-amber-600 font-bold text-xs border border-amber-700/40">
                              3
                            </span>
                          ) : (
                            <span className="text-zinc-500 font-semibold">{player.rank}</span>
                          )}
                        </td>

                        {/* Player */}
                        <td className="py-3.5 px-4 font-sans font-medium text-zinc-200">
                          <div className="flex items-center gap-2.5">
                            <UserAvatar
                              src={player.avatarUrl}
                              name={player.username}
                              size="sm"
                              className="h-7 w-7 text-xs"
                            />
                            <div>
                              <Link
                                href={`/profile/${player.username}`}
                                className="font-semibold text-zinc-100 hover:text-orange-400 transition-colors"
                              >
                                {player.username}
                              </Link>
                              {player.ratedContestCount < 5 && (
                                <span className="ml-2 text-[9px] text-zinc-500 font-mono">
                                  [Provisional]
                                </span>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* Division */}
                        <td className="py-3.5 px-4 font-sans">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${tierInfo.color}`}
                          >
                            <Shield className="h-3 w-3" />
                            {tierInfo.label}
                          </span>
                        </td>

                        {/* Rating */}
                        <td className="py-3.5 px-4 text-right">
                          <span className="text-base font-bold text-white tracking-tight">
                            {player.rating}
                          </span>
                        </td>

                        {/* Rated Contests */}
                        <td className="py-3.5 px-4 text-right text-zinc-400">
                          <span>{player.ratedContestCount}</span>
                        </td>

                        {/* Profile Link */}
                        <td className="py-3.5 px-4 text-center">
                          <Link href={`/profile/${player.username}`}>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 w-7 p-0 text-zinc-400 hover:text-white group-hover:bg-zinc-800"
                            >
                              <ArrowUpRight className="h-3.5 w-3.5" />
                            </Button>
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
