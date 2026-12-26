"use client";

import * as React from "react";
import Link from "next/link";
import {
  calculateTypingMetrics,
  type TypingDuration,
  type TypingCategory,
  type TypingAttemptDto,
  type TypingStatsDto,
  type TypingChallengeDto,
  type VerifyChallengeResultDto,
  type UserRewardSummaryDto,
  type RedemptionRequestDto,
  type RewardLedgerEntryDto,
  TYPING_PASSAGES,
} from "@skillhill/contracts";
import { useAuth } from "@/lib/auth-context";
import { apiClient } from "@/lib/api-client";
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  Badge,
  Button,
  cn,
} from "@skillhill/ui";
import {
  RotateCcw,
  Sparkles,
  Trophy,
  Zap,
  Target,
  Clock,
  History,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Play,
  ArrowRight,
  Code2,
  BookOpen,
  Keyboard,
  Award,
  Coins,
  Gift,
  CreditCard,
  AlertTriangle,
  RefreshCw,
} from "lucide-react";

const DURATIONS: TypingDuration[] = [15, 30, 60, 120];

export default function TypingTestPage() {
  const { user } = useAuth();

  // Navigation Tabs: "test" | "rewards" | "history"
  const [activeTab, setActiveTab] = React.useState<"test" | "rewards" | "history">("test");

  // Test configuration
  const [selectedCategory, setSelectedCategory] = React.useState<TypingCategory>("programming");
  const [selectedDuration, setSelectedDuration] = React.useState<TypingDuration>(60);

  // Active Challenge (server-issued or local fallback)
  const [activeChallenge, setActiveChallenge] = React.useState<TypingChallengeDto | null>(null);
  const [passageText, setPassageText] = React.useState<string>(
    TYPING_PASSAGES.programming[0].text
  );
  const [passageTitle, setPassageTitle] = React.useState<string>(
    TYPING_PASSAGES.programming[0].title
  );

  // Typing state
  const [userInput, setUserInput] = React.useState("");
  const [hasStarted, setHasStarted] = React.useState(false);
  const [isCompleted, setIsCompleted] = React.useState(false);

  // Precise timing state based on performance.now()
  const [elapsedSeconds, setElapsedSeconds] = React.useState(0);
  const startTimeRef = React.useRef<number | null>(null);
  const timerIntervalRef = React.useRef<NodeJS.Timeout | null>(null);

  // Hidden input element ref for capturing keyboard input
  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const passageContainerRef = React.useRef<HTMLDivElement | null>(null);

  // Results & Verification State
  const [lastVerification, setLastVerification] = React.useState<VerifyChallengeResultDto | null>(null);
  const [guestPbWpm, setGuestPbWpm] = React.useState<number>(0);
  const [userHistory, setUserHistory] = React.useState<TypingAttemptDto[]>([]);
  const [userStats, setUserStats] = React.useState<TypingStatsDto | null>(null);
  const [loadingHistory, setLoadingHistory] = React.useState(false);

  // Rewards State
  const [rewardSummary, setRewardSummary] = React.useState<UserRewardSummaryDto | null>(null);
  const [redemptions, setRedemptions] = React.useState<RedemptionRequestDto[]>([]);
  const [ledgerEntries, setLedgerEntries] = React.useState<RewardLedgerEntryDto[]>([]);
  const [loadingRewards, setLoadingRewards] = React.useState(false);
  const [redeemConfirmTier, setRedeemConfirmTier] = React.useState<{ points: number; rupees: number } | null>(null);
  const [submittingRedemption, setSubmittingRedemption] = React.useState(false);
  const [redemptionMessage, setRedemptionMessage] = React.useState<{ text: string; isError: boolean } | null>(null);

  // Load guest personal best from localStorage safely
  React.useEffect(() => {
    if (typeof window !== "undefined") {
      const storedPb = localStorage.getItem("skillhill_guest_typing_pb");
      if (storedPb) {
        const val = parseFloat(storedPb);
        if (!isNaN(val) && val > 0 && val <= 300) {
          setGuestPbWpm(val);
        }
      }
    }
  }, []);

  // Request a new authorized server challenge
  const requestNewChallenge = React.useCallback(
    async (cat = selectedCategory, dur = selectedDuration) => {
      try {
        const res = await apiClient<TypingChallengeDto>("/api/typing-rewards/challenge", {
          method: "POST",
          body: JSON.stringify({ category: cat, durationSeconds: dur }),
        });
        if (res.data) {
          setActiveChallenge(res.data);
          setPassageText(res.data.text);
          setPassageTitle(res.data.passageTitle);
          return;
        }
      } catch {
        // Fallback to local passage if offline or server challenge fails
      }

      // Local fallback
      const catPassages = TYPING_PASSAGES[cat] || TYPING_PASSAGES.programming;
      const randomP = catPassages[Math.floor(Math.random() * catPassages.length)];
      setActiveChallenge({
        challengeId: `local_${Date.now()}`,
        passageId: randomP.id,
        passageTitle: randomP.title,
        passageCategory: randomP.category,
        text: randomP.text,
        durationSeconds: dur,
        issuedAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 600000).toISOString(),
      });
      setPassageText(randomP.text);
      setPassageTitle(randomP.title);
    },
    [selectedCategory, selectedDuration]
  );

  // Initial challenge request on mount
  React.useEffect(() => {
    requestNewChallenge();
  }, [requestNewChallenge]);

  // Load user rewards summary, redemptions, and ledger
  const loadRewardData = React.useCallback(async () => {
    if (!user) return;
    setLoadingRewards(true);
    try {
      const [sumRes, redRes, ledRes] = await Promise.all([
        apiClient<UserRewardSummaryDto>("/api/typing-rewards/summary"),
        apiClient<RedemptionRequestDto[]>("/api/typing-rewards/redemptions?limit=10"),
        apiClient<RewardLedgerEntryDto[]>("/api/typing-rewards/ledger?limit=15"),
      ]);
      if (sumRes.data) setRewardSummary(sumRes.data);
      if (redRes.data) setRedemptions(redRes.data);
      if (ledRes.data) setLedgerEntries(ledRes.data);
    } catch {
      // Non-blocking
    } finally {
      setLoadingRewards(false);
    }
  }, [user]);

  // Load authenticated user stats and history
  const loadUserStatsAndHistory = React.useCallback(() => {
    if (!user) return;
    setLoadingHistory(true);
    Promise.all([
      apiClient<TypingAttemptDto[]>("/api/typing-test/attempts/me?limit=10"),
      apiClient<TypingStatsDto>("/api/typing-test/attempts/stats"),
    ])
      .then(([historyRes, statsRes]) => {
        if (historyRes.data) setUserHistory(historyRes.data);
        if (statsRes.data) setUserStats(statsRes.data);
      })
      .catch(() => {})
      .finally(() => setLoadingHistory(false));
  }, [user]);

  React.useEffect(() => {
    if (user) {
      loadRewardData();
      loadUserStatsAndHistory();
    }
  }, [user, loadRewardData, loadUserStatsAndHistory]);

  // Focus input automatically on mount and tab switch
  React.useEffect(() => {
    if (activeTab === "test" && !isCompleted && inputRef.current) {
      inputRef.current.focus();
    }
  }, [activeTab, isCompleted, passageText]);

  // Stop timer helper
  const stopTimer = React.useCallback(() => {
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
  }, []);

  // Reset entire test state & request new challenge
  const resetTest = React.useCallback(
    (newPassage = false) => {
      stopTimer();
      startTimeRef.current = null;
      setUserInput("");
      setHasStarted(false);
      setIsCompleted(false);
      setElapsedSeconds(0);
      setLastVerification(null);

      if (newPassage) {
        requestNewChallenge();
      }

      setTimeout(() => {
        if (inputRef.current) {
          inputRef.current.focus();
        }
      }, 50);
    },
    [stopTimer, requestNewChallenge]
  );

  // Switch category
  const handleCategoryChange = (cat: TypingCategory) => {
    setSelectedCategory(cat);
    requestNewChallenge(cat, selectedDuration);
    resetTest(false);
  };

  // Switch duration
  const handleDurationChange = (dur: TypingDuration) => {
    setSelectedDuration(dur);
    requestNewChallenge(selectedCategory, dur);
    resetTest(false);
  };

  // Finalize test and verify with backend
  const finalizeTest = React.useCallback(
    async (finalElapsed: number, finalInput: string) => {
      stopTimer();
      setIsCompleted(true);

      const challengeToVerify = activeChallenge;
      if (!challengeToVerify) return;

      try {
        const res = await apiClient<VerifyChallengeResultDto>("/api/typing-rewards/verify", {
          method: "POST",
          body: JSON.stringify({
            challengeId: challengeToVerify.challengeId,
            typedText: finalInput,
            clientElapsedSeconds: Math.max(0.5, finalElapsed),
          }),
        });

        if (res.data) {
          setLastVerification(res.data);

          // Update guest personal best if unauthenticated
          if (!user && typeof window !== "undefined") {
            if (res.data.attempt.wpm > guestPbWpm) {
              setGuestPbWpm(res.data.attempt.wpm);
              localStorage.setItem("skillhill_guest_typing_pb", res.data.attempt.wpm.toString());
            }
          }

          // Refresh user reward balance and history
          if (user) {
            loadRewardData();
            loadUserStatsAndHistory();
          }
        }
      } catch {
        // Fallback local metrics if offline
        let correct = 0;
        let errors = 0;
        for (let i = 0; i < finalInput.length; i++) {
          if (i < passageText.length && finalInput[i] === passageText[i]) {
            correct++;
          } else {
            errors++;
          }
        }
        const localMetrics = calculateTypingMetrics({
          totalCharsTyped: finalInput.length,
          correctChars: correct,
          uncorrectedErrors: errors,
          elapsedSeconds: finalElapsed,
          passageLength: passageText.length,
          durationSeconds: selectedDuration,
        });

        setLastVerification({
          attempt: {
            id: `local_${Date.now()}`,
            userId: user ? user.id : "guest",
            wpm: localMetrics.netWpm,
            grossWpm: localMetrics.grossWpm,
            accuracy: localMetrics.accuracy,
            durationSeconds: selectedDuration,
            elapsedSeconds: localMetrics.elapsedSeconds,
            correctChars: localMetrics.correctChars,
            incorrectChars: localMetrics.incorrectChars,
            totalChars: localMetrics.totalChars,
            passageCategory: selectedCategory,
            passageTitle,
            completed: finalInput.length >= passageText.length,
            createdAt: new Date().toISOString(),
          },
          pointsAwarded: 0,
          isEligible: false,
          eligibilityReason: "Network unavailable for server point verification",
          ruleVersion: 1,
        });
      }
    },
    [
      stopTimer,
      activeChallenge,
      passageText,
      selectedDuration,
      selectedCategory,
      passageTitle,
      user,
      guestPbWpm,
      loadRewardData,
      loadUserStatsAndHistory,
    ]
  );

  // Handle typing input
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (isCompleted) return;

    const val = e.target.value;

    // First keypress starts the high-precision timer
    if (!hasStarted && val.length > 0) {
      setHasStarted(true);
      startTimeRef.current = performance.now();

      timerIntervalRef.current = setInterval(() => {
        if (startTimeRef.current !== null) {
          const now = performance.now();
          const elapsed = (now - startTimeRef.current) / 1000;
          setElapsedSeconds(elapsed);

          // Check for timer expiration
          if (elapsed >= selectedDuration) {
            setUserInput((current) => {
              finalizeTest(selectedDuration, current);
              return current;
            });
          }
        }
      }, 50);
    }

    setUserInput(val);

    // Check if user completed the entire passage before timer expiry
    if (val.length >= passageText.length && val.length > 0) {
      const now = performance.now();
      const currentElapsed = startTimeRef.current !== null ? (now - startTimeRef.current) / 1000 : elapsedSeconds;
      finalizeTest(currentElapsed, val);
    }
  };

  // Execute redemption request
  const handleConfirmRedemption = async () => {
    if (!redeemConfirmTier) return;
    setSubmittingRedemption(true);
    setRedemptionMessage(null);
    try {
      const res = await apiClient<RedemptionRequestDto>("/api/typing-rewards/redeem", {
        method: "POST",
        body: JSON.stringify({ tierPoints: redeemConfirmTier.points }),
      });
      if (res.data) {
        setRedemptionMessage({
          text: `Redemption request for ₹${res.data.amountRupees} submitted! Staff will review and process manually.`,
          isError: false,
        });
        setRedeemConfirmTier(null);
        loadRewardData();
      }
    } catch (err: any) {
      setRedemptionMessage({ text: err.message || "Redemption request failed", isError: true });
    } finally {
      setSubmittingRedemption(false);
    }
  };

  // Derive live real-time metrics
  const liveMetrics = React.useMemo(() => {
    let correct = 0;
    let errors = 0;
    for (let i = 0; i < userInput.length; i++) {
      if (i < passageText.length) {
        if (userInput[i] === passageText[i]) {
          correct++;
        } else {
          errors++;
        }
      } else {
        errors++;
      }
    }

    return calculateTypingMetrics({
      totalCharsTyped: userInput.length,
      correctChars: correct,
      uncorrectedErrors: errors,
      elapsedSeconds,
      passageLength: passageText.length,
      durationSeconds: selectedDuration,
    });
  }, [userInput, passageText, elapsedSeconds, selectedDuration]);

  // Countdown timer display
  const remainingSeconds = Math.max(0, Math.ceil(selectedDuration - elapsedSeconds));

  // Determine skill level badge
  const getSkillBadge = (wpm: number) => {
    if (wpm >= 110) return { label: "Grandmaster", color: "bg-purple-500/20 text-purple-400 border-purple-500/40" };
    if (wpm >= 90) return { label: "Master", color: "bg-orange-500/20 text-orange-400 border-orange-500/40" };
    if (wpm >= 70) return { label: "Advanced", color: "bg-emerald-500/20 text-emerald-400 border-emerald-500/40" };
    if (wpm >= 50) return { label: "Skilled", color: "bg-blue-500/20 text-blue-400 border-blue-500/40" };
    if (wpm >= 30) return { label: "Intermediate", color: "bg-amber-500/20 text-amber-400 border-amber-500/40" };
    return { label: "Beginner", color: "bg-zinc-700/20 text-zinc-400 border-zinc-700/40" };
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Top Header & Rewards Telemetry Bar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-zinc-800/80 pb-6">
          <div className="space-y-1 animate-fade-in-up">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-orange-500/10 border border-orange-500/20 text-[#FF5722]">
                <Keyboard className="h-6 w-6" />
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                Typing Speed Benchmark & Rewards
              </h1>
            </div>
            <p className="text-sm text-zinc-400">
              Type real-world technical and literary passages. Earn points on qualifying tests and claim rupee rewards.
            </p>
          </div>

          {/* Quick Rewards Pill */}
          <div className="flex items-center gap-3">
            {user ? (
              <div className="flex items-center gap-3 bg-zinc-900/80 border border-zinc-800 px-4 py-2 rounded-2xl shadow-inner">
                <div className="flex items-center gap-2">
                  <Coins className="h-4 w-4 text-amber-400 animate-pulse" />
                  <div>
                    <div className="text-xs text-zinc-400 leading-none">Available Points</div>
                    <div className="text-sm font-bold text-amber-400 font-mono">
                      {rewardSummary?.availablePoints ?? 0} pts
                    </div>
                  </div>
                </div>
                <div className="h-7 w-[1px] bg-zinc-800" />
                <div>
                  <div className="text-xs text-zinc-400 leading-none">Estimated Cash</div>
                  <div className="text-sm font-bold text-emerald-400 font-mono">
                    ₹{(rewardSummary?.estimatedRupees ?? 0).toFixed(2)}
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2 bg-zinc-900/60 border border-zinc-800/80 px-3.5 py-2 rounded-xl text-xs text-zinc-400">
                <Gift className="h-4 w-4 text-[#FF5722]" />
                <span>
                  <Link href="/login" className="text-[#FF5722] hover:underline font-medium">
                    Sign in
                  </Link>{" "}
                  to earn cash rewards
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-2 border-b border-zinc-800 pb-2 overflow-x-auto scrollbar-none">
          <button
            onClick={() => setActiveTab("test")}
            className={`px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors flex items-center gap-2 shrink-0 ${
              activeTab === "test"
                ? "bg-[#FF5722] text-white"
                : "text-zinc-400 hover:text-white hover:bg-zinc-900"
            }`}
          >
            <Zap className="h-4 w-4" />
            Speed Arena
          </button>
          <button
            onClick={() => setActiveTab("rewards")}
            className={`px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors flex items-center gap-2 shrink-0 ${
              activeTab === "rewards"
                ? "bg-[#FF5722] text-white"
                : "text-zinc-400 hover:text-white hover:bg-zinc-900"
            }`}
          >
            <Coins className="h-4 w-4" />
            Rewards & Redemptions
          </button>
          <button
            onClick={() => setActiveTab("history")}
            className={`px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors flex items-center gap-2 shrink-0 ${
              activeTab === "history"
                ? "bg-[#FF5722] text-white"
                : "text-zinc-400 hover:text-white hover:bg-zinc-900"
            }`}
          >
            <History className="h-4 w-4" />
            My Attempt History
          </button>
        </div>

        {/* TAB 1: SPEED ARENA */}
        {activeTab === "test" && (
          <div className="space-y-6">
            {/* Control Bar: Categories & Durations */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-zinc-900/60 p-3 rounded-2xl border border-zinc-800/80">
              {/* Category Selection */}
              <div className="flex items-center gap-1 w-full sm:w-auto">
                {(
                  [
                    { id: "programming", label: "Programming", icon: Code2 },
                    { id: "general", label: "General", icon: BookOpen },
                    { id: "literature", label: "Philosophy", icon: Award },
                  ] as const
                ).map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    onClick={() => handleCategoryChange(id)}
                    className={cn(
                      "flex-1 sm:flex-initial px-3 py-1.5 rounded-xl text-xs font-medium transition-all flex items-center justify-center gap-1.5",
                      selectedCategory === id
                        ? "bg-[#FF5722] text-white shadow-md shadow-orange-950/40"
                        : "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/60"
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {label}
                  </button>
                ))}
              </div>

              {/* Duration Selection */}
              <div className="flex items-center gap-1 bg-zinc-950/80 p-1 rounded-xl border border-zinc-800/60 w-full sm:w-auto justify-center">
                {DURATIONS.map((dur) => (
                  <button
                    key={dur}
                    onClick={() => handleDurationChange(dur)}
                    className={cn(
                      "px-3 py-1 rounded-lg text-xs font-semibold font-mono transition-all",
                      selectedDuration === dur
                        ? "bg-zinc-800 text-orange-400 shadow-sm"
                        : "text-zinc-500 hover:text-zinc-300"
                    )}
                  >
                    {dur}s
                  </button>
                ))}
              </div>

              {/* Passage Refresh */}
              <Button
                variant="outline"
                size="sm"
                onClick={() => resetTest(true)}
                className="w-full sm:w-auto border-zinc-800 hover:bg-zinc-800 text-zinc-300 flex items-center gap-1.5"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                New Passage
              </Button>
            </div>

            {/* Live Metrics Dashboard */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <Card className="bg-zinc-900/50 border-zinc-800/80 motion-card">
                <CardContent className="p-4 flex items-center justify-between">
                  <div>
                    <div className="text-xs text-zinc-400 font-medium">Time Remaining</div>
                    <div className="text-2xl sm:text-3xl font-extrabold text-white font-mono mt-0.5">
                      {remainingSeconds}
                      <span className="text-xs text-zinc-500 font-normal ml-1">s</span>
                    </div>
                  </div>
                  <Clock className="h-7 w-7 text-orange-500/40" />
                </CardContent>
              </Card>

              <Card className="bg-zinc-900/50 border-zinc-800/80 motion-card">
                <CardContent className="p-4 flex items-center justify-between">
                  <div>
                    <div className="text-xs text-zinc-400 font-medium">Net Speed</div>
                    <div className="text-2xl sm:text-3xl font-extrabold text-[#FF5722] font-mono mt-0.5">
                      {liveMetrics.netWpm}
                      <span className="text-xs text-zinc-500 font-normal ml-1">WPM</span>
                    </div>
                  </div>
                  <Zap className="h-7 w-7 text-orange-500/40" />
                </CardContent>
              </Card>

              <Card className="bg-zinc-900/50 border-zinc-800/80 motion-card">
                <CardContent className="p-4 flex items-center justify-between">
                  <div>
                    <div className="text-xs text-zinc-400 font-medium">Accuracy</div>
                    <div className="text-2xl sm:text-3xl font-extrabold text-emerald-400 font-mono mt-0.5">
                      {liveMetrics.accuracy}
                      <span className="text-xs text-zinc-500 font-normal ml-0.5">%</span>
                    </div>
                  </div>
                  <Target className="h-7 w-7 text-emerald-500/40" />
                </CardContent>
              </Card>

              <Card className="bg-zinc-900/50 border-zinc-800/80 motion-card">
                <CardContent className="p-4 flex items-center justify-between">
                  <div>
                    <div className="text-xs text-zinc-400 font-medium">Errors / Total</div>
                    <div className="text-2xl sm:text-3xl font-extrabold text-white font-mono mt-0.5">
                      <span className="text-rose-400">{liveMetrics.incorrectChars}</span>
                      <span className="text-xs text-zinc-500 font-normal mx-1">/</span>
                      <span className="text-zinc-300 text-xl">{liveMetrics.totalChars}</span>
                    </div>
                  </div>
                  <AlertCircle className="h-7 w-7 text-rose-500/40" />
                </CardContent>
              </Card>
            </div>

            {/* Interactive Passage Arena */}
            <div
              onClick={() => inputRef.current?.focus()}
              className={cn(
                "relative cursor-text rounded-2xl border bg-zinc-900/70 p-6 sm:p-8 transition-all min-h-[200px] flex flex-col justify-between shadow-2xl",
                hasStarted && !isCompleted
                  ? "border-orange-500/50 shadow-orange-950/10 ring-1 ring-orange-500/30"
                  : "border-zinc-800/80 hover:border-zinc-700/80"
              )}
            >
              {/* Passage Title Bar */}
              <div className="flex items-center justify-between mb-4 border-b border-zinc-800/60 pb-2">
                <div className="text-xs font-semibold text-zinc-400 uppercase tracking-wider flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-orange-500 animate-pulse" />
                  {passageTitle}
                </div>
                <div className="text-xs text-zinc-500 font-mono">
                  Progress: {liveMetrics.completionPercent}%
                </div>
              </div>

              {/* Character by Character Rendering */}
              <div
                ref={passageContainerRef}
                className="font-mono text-lg sm:text-xl md:text-2xl leading-relaxed tracking-wide select-none overflow-hidden max-h-[220px]"
              >
                {passageText.split("").map((char, index) => {
                  let charClass = "text-zinc-600 transition-colors duration-75";
                  const isCurrent = index === userInput.length;

                  if (index < userInput.length) {
                    if (userInput[index] === char) {
                      charClass = "text-white font-medium";
                    } else {
                      charClass = "text-rose-400 bg-rose-950/50 underline decoration-rose-500 font-medium";
                    }
                  }

                  return (
                    <span key={index} className="relative inline">
                      {isCurrent && (
                        <span className="absolute -left-[1px] top-1 bottom-1 w-[2px] bg-[#FF5722] animate-caret shadow-[0_0_8px_#FF5722]" />
                      )}
                      <span className={charClass}>{char}</span>
                    </span>
                  );
                })}
              </div>

              {/* Invisible Input Capture */}
              <input
                ref={inputRef}
                type="text"
                value={userInput}
                onChange={handleInputChange}
                disabled={isCompleted}
                onPaste={(e) => e.preventDefault()}
                className="opacity-0 absolute inset-0 pointer-events-auto cursor-text"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck="false"
              />

              {/* Start Hint */}
              {!hasStarted && !isCompleted && (
                <div className="mt-6 flex items-center justify-center gap-2 text-xs text-zinc-400 bg-zinc-950/60 py-2 rounded-xl border border-zinc-800/50 animate-pulse">
                  <Play className="h-3.5 w-3.5 text-[#FF5722]" />
                  <span>Start typing any key to begin benchmark countdown.</span>
                </div>
              )}
            </div>

            {/* Results Modal */}
            {isCompleted && lastVerification && (
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900/90 p-6 sm:p-8 shadow-2xl backdrop-blur-md animate-pop-in space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-800 pb-4">
                  <div className="flex items-center gap-3">
                    <div className="p-3 rounded-2xl bg-orange-500/20 text-[#FF5722] border border-orange-500/30">
                      <Trophy className="h-7 w-7" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-xl sm:text-2xl font-extrabold text-white">Test Complete!</h2>
                        <Badge
                          variant="outline"
                          className={cn("text-xs uppercase font-bold", getSkillBadge(lastVerification.attempt.wpm).color)}
                        >
                          {getSkillBadge(lastVerification.attempt.wpm).label}
                        </Badge>
                      </div>
                      <p className="text-xs text-zinc-400 mt-0.5">
                        Completed in {lastVerification.attempt.elapsedSeconds}s · Rule Version {lastVerification.ruleVersion}
                      </p>
                    </div>
                  </div>

                  {/* Points Award Celebration */}
                  {lastVerification.pointsAwarded > 0 ? (
                    <div className="flex items-center gap-2 bg-amber-500/10 border border-amber-500/30 px-4 py-2 rounded-xl text-amber-400">
                      <Sparkles className="h-5 w-5 animate-spin" />
                      <div>
                        <div className="text-xs text-zinc-400 leading-none">Reward Credited</div>
                        <div className="text-base font-bold font-mono">+{lastVerification.pointsAwarded} Points!</div>
                      </div>
                    </div>
                  ) : lastVerification.eligibilityReason ? (
                    <div className="text-xs text-zinc-400 bg-zinc-950/60 border border-zinc-800 px-3 py-1.5 rounded-lg max-w-xs">
                      <span className="text-amber-400 font-medium">No points awarded: </span>
                      {lastVerification.eligibilityReason}
                    </div>
                  ) : !user ? (
                    <Link
                      href="/login"
                      className="px-3.5 py-1.5 bg-[#FF5722] text-white text-xs font-semibold rounded-xl hover:bg-[#E64A19] transition-all flex items-center gap-1.5"
                    >
                      <Gift className="h-3.5 w-3.5" />
                      Sign In to Claim Rewards
                    </Link>
                  ) : null}
                </div>

                {/* Score Breakdown */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-center">
                  <div className="p-4 rounded-xl bg-zinc-950/60 border border-zinc-800/80">
                    <div className="text-xs text-zinc-400">Net WPM</div>
                    <div className="text-3xl font-extrabold text-[#FF5722] font-mono mt-1">
                      {lastVerification.attempt.wpm}
                    </div>
                    <div className="text-[11px] text-zinc-500 mt-1">Accuracy adjusted</div>
                  </div>

                  <div className="p-4 rounded-xl bg-zinc-950/60 border border-zinc-800/80">
                    <div className="text-xs text-zinc-400">Gross WPM</div>
                    <div className="text-3xl font-extrabold text-white font-mono mt-1">
                      {lastVerification.attempt.grossWpm}
                    </div>
                    <div className="text-[11px] text-zinc-500 mt-1">Raw keystrokes</div>
                  </div>

                  <div className="p-4 rounded-xl bg-zinc-950/60 border border-zinc-800/80">
                    <div className="text-xs text-zinc-400">Accuracy</div>
                    <div className="text-3xl font-extrabold text-emerald-400 font-mono mt-1">
                      {lastVerification.attempt.accuracy}%
                    </div>
                    <div className="text-[11px] text-zinc-500 mt-1">
                      {lastVerification.attempt.correctChars}/{lastVerification.attempt.totalChars} chars
                    </div>
                  </div>

                  <div className="p-4 rounded-xl bg-zinc-950/60 border border-zinc-800/80">
                    <div className="text-xs text-zinc-400">Errors</div>
                    <div className="text-3xl font-extrabold text-rose-400 font-mono mt-1">
                      {lastVerification.attempt.incorrectChars}
                    </div>
                    <div className="text-[11px] text-zinc-500 mt-1">Mistakes</div>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t border-zinc-800">
                  <div className="text-xs text-zinc-400">
                    Press <kbd className="px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-300 font-mono text-[10px]">Retry</kbd> to benchmark again with the same duration.
                  </div>
                  <div className="flex items-center gap-2 w-full sm:w-auto">
                    <Button
                      onClick={() => resetTest(false)}
                      className="flex-1 sm:flex-initial bg-[#FF5722] hover:bg-[#E64A19] text-white flex items-center justify-center gap-2"
                    >
                      <RotateCcw className="h-4 w-4" />
                      Try Again
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => resetTest(true)}
                      className="flex-1 sm:flex-initial border-zinc-800 text-zinc-300 hover:bg-zinc-800 flex items-center justify-center gap-2"
                    >
                      Next Passage
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: REWARDS & REDEMPTION */}
        {activeTab === "rewards" && (
          <div className="space-y-6">
            {redemptionMessage && (
              <div
                className={`p-4 rounded-xl border flex items-center gap-3 text-sm ${
                  redemptionMessage.isError
                    ? "bg-rose-950/40 border-rose-800/80 text-rose-300"
                    : "bg-emerald-950/40 border-emerald-800/80 text-emerald-300"
                }`}
              >
                {redemptionMessage.isError ? (
                  <AlertCircle className="h-5 w-5 shrink-0" />
                ) : (
                  <CheckCircle2 className="h-5 w-5 shrink-0" />
                )}
                <span>{redemptionMessage.text}</span>
              </div>
            )}

            {!user ? (
              <Card className="border-zinc-800 bg-zinc-900/60 p-8 text-center space-y-4">
                <Coins className="h-12 w-12 text-[#FF5722] mx-auto animate-bounce" />
                <h3 className="text-xl font-bold text-white">Create an Account to Earn Persistent Rewards</h3>
                <p className="text-sm text-zinc-400 max-w-md mx-auto">
                  Registered players accumulate reward points on every qualifying typing test. Convert points to cash rewards starting at 100 points (₹10).
                </p>
                <div className="flex items-center justify-center gap-3 pt-2">
                  <Link
                    href="/register"
                    className="px-5 py-2.5 rounded-xl bg-[#FF5722] text-white font-semibold text-sm hover:bg-[#E64A19] transition-all"
                  >
                    Register Account
                  </Link>
                  <Link
                    href="/login"
                    className="px-5 py-2.5 rounded-xl border border-zinc-800 text-zinc-300 font-semibold text-sm hover:bg-zinc-900 transition-all"
                  >
                    Sign In
                  </Link>
                </div>
              </Card>
            ) : (
              <>
                {/* Balance & Daily Cap Overview */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <Card className="border-zinc-800/80 bg-gradient-to-br from-zinc-900 to-zinc-950 p-6 space-y-2">
                    <div className="text-xs text-zinc-400 font-medium">Available Points Balance</div>
                    <div className="text-3xl sm:text-4xl font-extrabold text-amber-400 font-mono">
                      {rewardSummary?.availablePoints ?? 0}
                      <span className="text-sm text-zinc-500 font-normal ml-1">pts</span>
                    </div>
                    <div className="text-xs text-emerald-400 font-medium">
                      ≈ ₹{(rewardSummary?.estimatedRupees ?? 0).toFixed(2)} Estimated Value
                    </div>
                  </Card>

                  <Card className="border-zinc-800/80 bg-zinc-900/60 p-6 space-y-2">
                    <div className="text-xs text-zinc-400 font-medium">Daily Allowance Progress</div>
                    <div className="text-2xl font-bold text-white font-mono">
                      {rewardSummary?.pointsEarnedToday ?? 0} / {rewardSummary?.dailyCap ?? 200} pts
                    </div>
                    <div className="w-full bg-zinc-800 rounded-full h-2 mt-2">
                      <div
                        className="bg-[#FF5722] h-2 rounded-full transition-all"
                        style={{
                          width: `${Math.min(
                            100,
                            ((rewardSummary?.pointsEarnedToday ?? 0) / (rewardSummary?.dailyCap || 200)) * 100
                          )}%`,
                        }}
                      />
                    </div>
                    <div className="text-[11px] text-zinc-500">
                      {rewardSummary?.dailyRemaining ?? 0} points remaining today
                    </div>
                  </Card>

                  <Card className="border-zinc-800/80 bg-zinc-900/60 p-6 space-y-2">
                    <div className="text-xs text-zinc-400 font-medium">Lifetime Activity</div>
                    <div className="flex justify-between text-xs py-1 border-b border-zinc-800/60">
                      <span className="text-zinc-500">Total Earned:</span>
                      <span className="text-emerald-400 font-mono font-bold">
                        {rewardSummary?.totalEarnedPoints ?? 0} pts
                      </span>
                    </div>
                    <div className="flex justify-between text-xs py-1 border-b border-zinc-800/60">
                      <span className="text-zinc-500">Total Redeemed:</span>
                      <span className="text-amber-400 font-mono font-bold">
                        {rewardSummary?.totalRedeemedPoints ?? 0} pts
                      </span>
                    </div>
                    <div className="flex justify-between text-xs py-1">
                      <span className="text-zinc-500">Active Rule:</span>
                      <span className="text-zinc-300 font-mono">v{rewardSummary?.ruleVersion ?? 1}</span>
                    </div>
                  </Card>
                </div>

                {/* Available Redemption Tiers */}
                <Card className="border-zinc-800/80 bg-zinc-900/50">
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-base text-zinc-200 flex items-center gap-2">
                        <Gift className="h-5 w-5 text-[#FF5722]" />
                        Claim Cash Payout Tiers
                      </CardTitle>
                      <Badge variant="outline" className="text-[11px] text-zinc-400 border-zinc-800">
                        PAYMENT_ENABLED=false (Manual Review)
                      </Badge>
                    </div>
                    <p className="text-xs text-zinc-400 mt-1">
                      Exchange accumulated points for payout requests. Review and manual settlement occur following staff audit.
                    </p>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      {(rewardSummary?.activeTiers ?? []).map((tier) => {
                        const canAfford = (rewardSummary?.availablePoints ?? 0) >= tier.points;
                        return (
                          <div
                            key={tier.points}
                            className={cn(
                              "p-4 rounded-xl border flex flex-col justify-between space-y-3 transition-all",
                              canAfford
                                ? "border-orange-500/40 bg-zinc-900/80 hover:border-orange-500"
                                : "border-zinc-800/80 bg-zinc-950/40 opacity-70"
                            )}
                          >
                            <div>
                              <div className="text-xs text-zinc-400 font-medium">Reward Payout</div>
                              <div className="text-2xl font-extrabold text-emerald-400 font-mono mt-0.5">
                                ₹{tier.rupees}
                              </div>
                              <div className="text-xs text-amber-400 font-mono mt-1">
                                Requires {tier.points} points
                              </div>
                              {tier.label && <div className="text-[11px] text-zinc-500 mt-1">{tier.label}</div>}
                            </div>

                            <Button
                              size="sm"
                              disabled={!canAfford}
                              onClick={() => setRedeemConfirmTier({ points: tier.points, rupees: tier.rupees })}
                              className={cn(
                                "w-full text-xs font-semibold",
                                canAfford
                                  ? "bg-[#FF5722] hover:bg-[#E64A19] text-white"
                                  : "bg-zinc-800 text-zinc-500 cursor-not-allowed"
                              )}
                            >
                              {canAfford ? `Redeem ₹${tier.rupees}` : `Need ${tier.points - (rewardSummary?.availablePoints ?? 0)} more pts`}
                            </Button>
                          </div>
                        );
                      })}
                    </div>
                  </CardContent>
                </Card>

                {/* Redemption Requests History */}
                <Card className="border-zinc-800/80 bg-zinc-900/50">
                  <CardHeader className="pb-3 flex flex-row items-center justify-between">
                    <CardTitle className="text-base text-zinc-200 flex items-center gap-2">
                      <CreditCard className="h-5 w-5 text-zinc-400" />
                      My Redemption Requests
                    </CardTitle>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={loadRewardData}
                      className="border-zinc-800 text-zinc-400 hover:text-white"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                    </Button>
                  </CardHeader>
                  <CardContent>
                    <div className="overflow-x-auto rounded-xl border border-zinc-800/80">
                      <table className="w-full text-left text-xs text-zinc-300">
                        <thead className="bg-zinc-950/80 text-[11px] uppercase tracking-wider text-zinc-400 border-b border-zinc-800">
                          <tr>
                            <th className="p-3">Points</th>
                            <th className="p-3">Amount</th>
                            <th className="p-3">Status</th>
                            <th className="p-3">Requested At</th>
                            <th className="p-3">Notes / Reference</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-800/60 font-mono">
                          {redemptions.length === 0 ? (
                            <tr>
                              <td colSpan={5} className="p-6 text-center text-zinc-500 font-sans">
                                No redemptions requested yet. Complete typing tests to earn qualifying points!
                              </td>
                            </tr>
                          ) : (
                            redemptions.map((r) => (
                              <tr key={r.id} className="hover:bg-zinc-850/40">
                                <td className="p-3 text-amber-400 font-bold">{r.points} pts</td>
                                <td className="p-3 text-emerald-400 font-bold">₹{r.amountRupees}</td>
                                <td className="p-3 font-sans">
                                  <Badge
                                    variant="outline"
                                    className={cn(
                                      "text-[10px] uppercase font-bold",
                                      r.status === "pending"
                                        ? "border-amber-500/40 text-amber-400 bg-amber-500/10"
                                        : r.status === "approved"
                                        ? "border-blue-500/40 text-blue-400 bg-blue-500/10"
                                        : r.status === "paid"
                                        ? "border-emerald-500/40 text-emerald-400 bg-emerald-500/10"
                                        : "border-rose-500/40 text-rose-400 bg-rose-500/10"
                                    )}
                                  >
                                    {r.status}
                                  </Badge>
                                </td>
                                <td className="p-3 text-zinc-400 text-[11px]">
                                  {new Date(r.createdAt).toLocaleDateString()}
                                </td>
                                <td className="p-3 text-zinc-400 text-[11px] font-sans">
                                  {r.status === "rejected" && (
                                    <span className="text-rose-400 italic">
                                      Refunded: {r.rejectionReason || "Criteria not met"}
                                    </span>
                                  )}
                                  {r.status === "paid" && (
                                    <span className="text-emerald-400 font-mono">
                                      Ref: {r.payoutReference}
                                    </span>
                                  )}
                                  {r.status === "pending" && (
                                    <span className="text-zinc-500 italic">Awaiting staff review</span>
                                  )}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </CardContent>
                </Card>

                {/* Points Ledger Activity */}
                <Card className="border-zinc-800/80 bg-zinc-900/50">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base text-zinc-200 flex items-center gap-2">
                      <History className="h-5 w-5 text-zinc-400" />
                      Points Activity Ledger
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="overflow-x-auto rounded-xl border border-zinc-800/80">
                      <table className="w-full text-left text-xs text-zinc-300">
                        <thead className="bg-zinc-950/80 text-[11px] uppercase tracking-wider text-zinc-400 border-b border-zinc-800">
                          <tr>
                            <th className="p-3">Type</th>
                            <th className="p-3">Points Delta</th>
                            <th className="p-3">Balance After</th>
                            <th className="p-3">Description</th>
                            <th className="p-3">Timestamp</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-800/60 font-mono">
                          {ledgerEntries.length === 0 ? (
                            <tr>
                              <td colSpan={5} className="p-6 text-center text-zinc-500 font-sans">
                                No ledger transactions recorded yet.
                              </td>
                            </tr>
                          ) : (
                            ledgerEntries.map((e) => (
                              <tr key={e.id} className="hover:bg-zinc-850/40">
                                <td className="p-3 font-sans">
                                  <span
                                    className={`text-[10px] px-2 py-0.5 rounded uppercase font-semibold ${
                                      e.type === "earn_typing"
                                        ? "bg-emerald-500/20 text-emerald-400"
                                        : e.type === "redeem_request"
                                        ? "bg-amber-500/20 text-amber-400"
                                        : "bg-purple-500/20 text-purple-400"
                                    }`}
                                  >
                                    {e.type}
                                  </span>
                                </td>
                                <td className={`p-3 font-bold ${e.pointsDelta > 0 ? "text-emerald-400" : "text-rose-400"}`}>
                                  {e.pointsDelta > 0 ? `+${e.pointsDelta}` : e.pointsDelta}
                                </td>
                                <td className="p-3 text-zinc-200">{e.balanceAfter} pts</td>
                                <td className="p-3 text-zinc-300 font-sans text-xs">{e.description}</td>
                                <td className="p-3 text-zinc-400 text-[11px]">
                                  {new Date(e.createdAt).toLocaleDateString()}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </CardContent>
                </Card>
              </>
            )}

            {/* Transparent Earning Policy Accordion/Card */}
            <Card className="border-zinc-800/80 bg-zinc-900/30 p-6 space-y-3">
              <h4 className="text-sm font-bold text-white flex items-center gap-2">
                <HelpCircle className="h-4 w-4 text-[#FF5722]" />
                How are Typing Points and Rupee Rewards Calculated?
              </h4>
              <div className="text-xs text-zinc-400 space-y-2 leading-relaxed">
                <p>
                  <strong>Scoring Formula:</strong> Points earned per attempt ={" "}
                  <code className="text-orange-400 font-mono bg-zinc-900 px-1.5 py-0.5 rounded">
                    floor(Net WPM × Accuracy / 100)
                  </code>
                  . For example, a 60 Net WPM score with 95% accuracy yields 57 points (capped by the 50 pts/attempt limit).
                </p>
                <p>
                  <strong>Eligibility Safeguards:</strong> Tests must maintain at least <strong>85% accuracy</strong> and a minimum <strong>15 seconds duration</strong>.
                  Daily earning is capped at <strong>200 points per account</strong> to ensure fair access.
                </p>
                <p>
                  <strong>Payment Disclaimer:</strong> In accordance with platform governance,{" "}
                  <code className="text-zinc-300 font-mono">PAYMENT_ENABLED=false</code>. Redemptions create a verifiable pending ledger request that is manually audited and settled offline by staff.
                </p>
              </div>
            </Card>
          </div>
        )}

        {/* TAB 3: MY ATTEMPT HISTORY */}
        {activeTab === "history" && (
          <Card className="border-zinc-800/80 bg-zinc-900/50">
            <CardHeader className="pb-3 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base text-zinc-200">Personal Attempt Stream</CardTitle>
                <p className="text-xs text-zinc-400 mt-1">
                  Verified server-side test logs and speed progression.
                </p>
              </div>
              {userStats && (
                <div className="flex items-center gap-3 text-xs">
                  <div className="bg-zinc-950 px-3 py-1.5 rounded-lg border border-zinc-800">
                    <span className="text-zinc-500">Personal Best: </span>
                    <span className="text-[#FF5722] font-mono font-bold">{userStats.personalBestWpm} WPM</span>
                  </div>
                  <div className="bg-zinc-950 px-3 py-1.5 rounded-lg border border-zinc-800">
                    <span className="text-zinc-500">Avg Speed: </span>
                    <span className="text-emerald-400 font-mono font-bold">{userStats.averageWpm} WPM</span>
                  </div>
                </div>
              )}
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto rounded-xl border border-zinc-800/80">
                <table className="w-full text-left text-xs text-zinc-300">
                  <thead className="bg-zinc-950/80 text-[11px] uppercase tracking-wider text-zinc-400 border-b border-zinc-800">
                    <tr>
                      <th className="p-3">Date</th>
                      <th className="p-3">Net WPM</th>
                      <th className="p-3">Gross WPM</th>
                      <th className="p-3">Accuracy</th>
                      <th className="p-3">Duration</th>
                      <th className="p-3">Points Awarded</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/60 font-mono">
                    {loadingHistory ? (
                      <tr>
                        <td colSpan={6} className="p-6 text-center text-zinc-500 font-sans">
                          Loading attempt history...
                        </td>
                      </tr>
                    ) : userHistory.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-6 text-center text-zinc-500 font-sans">
                          No typing tests recorded yet. Complete a test in the Speed Arena to build your benchmark!
                        </td>
                      </tr>
                    ) : (
                      userHistory.map((att) => (
                        <tr key={att.id} className="hover:bg-zinc-850/40">
                          <td className="p-3 text-zinc-400 text-[11px]">
                            {new Date(att.createdAt).toLocaleDateString()}
                          </td>
                          <td className="p-3 text-[#FF5722] font-bold">{att.wpm} WPM</td>
                          <td className="p-3 text-zinc-300">{att.grossWpm} WPM</td>
                          <td className="p-3 text-emerald-400">{att.accuracy}%</td>
                          <td className="p-3 text-zinc-400">{att.durationSeconds}s</td>
                          <td className="p-3 text-amber-400 font-bold">
                            {(att as any).pointsAwarded ? `+${(att as any).pointsAwarded} pts` : "—"}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Redemption Confirmation Modal */}
      {redeemConfirmTier && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-fade-in">
          <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-950 p-6 shadow-2xl space-y-4">
            <h3 className="text-lg font-bold text-white flex items-center gap-2">
              <Gift className="h-5 w-5 text-[#FF5722]" />
              Confirm Reward Redemption
            </h3>

            <div className="p-4 bg-zinc-900/60 rounded-xl border border-zinc-800/80 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-zinc-400">Points to Deduct:</span>
                <span className="text-amber-400 font-mono font-bold">{redeemConfirmTier.points} points</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Payout Value:</span>
                <span className="text-emerald-400 font-mono font-bold text-sm">₹{redeemConfirmTier.rupees}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Remaining Balance After:</span>
                <span className="text-zinc-200 font-mono">
                  {(rewardSummary?.availablePoints ?? 0) - redeemConfirmTier.points} points
                </span>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-400/90 leading-relaxed">
              <p>
                <strong>Notice:</strong> Automatic bank transfers are currently locked (<code className="text-amber-300">PAYMENT_ENABLED=false</code>).
                This request will be placed in the staff review queue and settled manually. Points will be automatically refunded if rejected.
              </p>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-zinc-800">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setRedeemConfirmTier(null)}
                className="border-zinc-800 text-zinc-300"
              >
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={handleConfirmRedemption}
                disabled={submittingRedemption}
                className="bg-[#FF5722] hover:bg-[#E64A19] text-white"
              >
                {submittingRedemption ? "Submitting..." : "Confirm & Redeem"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
