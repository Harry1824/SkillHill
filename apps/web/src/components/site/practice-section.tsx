"use client";

import * as React from "react";
import Link from "next/link";
import { Card, CardHeader, CardTitle, CardContent, CardFooter, Badge, Button } from "@skillhill/ui";
import { ArrowRight, Code2 } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import type { ProblemSummaryDto } from "@skillhill/contracts";

export function PracticeSection() {
  const [problems, setProblems] = React.useState<ProblemSummaryDto[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);

  React.useEffect(() => {
    setIsLoading(true);
    apiClient<ProblemSummaryDto[]>("/api/problems?limit=3")
      .then((res) => {
        if (res.data) {
          setProblems(res.data);
        }
      })
      .catch(() => setProblems([]))
      .finally(() => setIsLoading(false));
  }, []);

  return (
    <section className="py-16 sm:py-24 border-t border-zinc-900 bg-zinc-950/40">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <span className="text-xs font-semibold uppercase tracking-wider text-orange-400">
            Practice Library
          </span>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-zinc-100 sm:text-3xl">
            Sharpen your edge, free
          </h2>
          <p className="mt-2 text-sm text-zinc-400">
            Algorithmic problems with automated evaluation across Python, Node.js, TypeScript, Java, and C++.
          </p>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-16">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-orange-500 border-t-transparent" />
          </div>
        ) : problems.length > 0 ? (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {problems.map((problem) => {
              const isEasy = problem.difficulty === "easy";
              const isMedium = problem.difficulty === "medium";

              return (
                <Card
                  key={problem.id}
                  className="flex flex-col justify-between motion-card animate-fade-in-up bg-zinc-900/60"
                >
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between mb-2">
                      <Badge
                        variant={isEasy ? "success" : isMedium ? "warning" : "danger"}
                        className="text-[10px] uppercase font-bold"
                      >
                        {problem.difficulty}
                      </Badge>
                      <span className="text-[11px] text-zinc-500 tabular-nums font-mono">
                        {problem.solvedCount.toLocaleString()} Solves
                      </span>
                    </div>
                    <CardTitle className="text-base text-zinc-100">
                      {problem.title}
                    </CardTitle>
                  </CardHeader>

                  <CardContent className="py-2">
                    <div className="flex flex-wrap gap-1.5">
                      {problem.tags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded bg-zinc-800/80 px-2 py-0.5 text-[10px] text-zinc-400 font-mono"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  </CardContent>

                  <CardFooter className="pt-3">
                    <Link href={`/problems/${problem.slug}`} className="w-full">
                      <Button variant="outline" size="sm" className="w-full gap-2 text-xs motion-press">
                        <Code2 className="h-3.5 w-3.5 text-orange-400" />
                        <span>Solve Problem</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    </Link>
                  </CardFooter>
                </Card>
              );
            })}
          </div>
        ) : (
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-8 text-center text-xs text-zinc-500 font-mono">
            Problem library is currently loading.
          </div>
        )}

        {/* Typing Speed Test Feature Callout */}
        <div className="mt-8 rounded-2xl border border-orange-500/20 bg-gradient-to-r from-orange-950/20 via-zinc-900/40 to-zinc-950 p-6 sm:p-8 flex flex-col sm:flex-row items-center justify-between gap-6 motion-card">
          <div className="space-y-1 text-center sm:text-left">
            <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full border border-orange-500/30 bg-orange-500/10 text-orange-400 text-[11px] font-mono font-medium">
              <span>NEW: SKILL BENCHMARK</span>
            </div>
            <h3 className="text-lg font-bold text-zinc-100">Speed Typing Mastery</h3>
            <p className="text-xs text-zinc-400 max-w-xl">
              Benchmark your raw WPM and accuracy across real code, algorithms, and technical prose with precision timers.
            </p>
          </div>
          <Link href="/typing-test" className="shrink-0 w-full sm:w-auto">
            <Button variant="primary" size="md" className="w-full sm:w-auto gap-2 text-xs font-semibold motion-press">
              <span>Launch Typing Test</span>
              <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
        </div>

        <div className="mt-8 text-center">
          <Link href="/problems">
            <Button variant="outline" size="md" className="gap-2 border-zinc-800 text-xs motion-press">
              <span>View full problem catalog</span>
              <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
        </div>
      </div>
    </section>
  );
}
