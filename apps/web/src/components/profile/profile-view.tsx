"use client";

import React, { useState, useEffect, useTransition } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { apiClient } from "@/lib/api-client";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  Button,
  Input,
  PasswordInput,
  Badge,
  StatCard,
  UserAvatar,
  cn,
} from "@skillhill/ui";
import {
  User as UserIcon,
  ShieldCheck,
  KeyRound,
  AlertCircle,
  CheckCircle2,
  Lock,
  Code2,
  CheckCircle,
  Clock,
  History,
  Trophy,
  Coins,
  BookOpen,
  Flame,
  Search,
  ChevronLeft,
  ChevronRight,
  Filter,
  ExternalLink,
  Shield,
  Award,
  Zap,
  Target,
  Terminal,
  Calendar,
  Layers,
  Sparkles,
  Upload,
  Trash2,
  Camera,
  Image as ImageIcon,
} from "lucide-react";

import {
  DIVISION_THRESHOLDS,
  type DivisionTier,
  type PublicProfileDto,
  type UserStatsDto,
  type SolvedProblemItemDto,
  type SolvedProblemsResponseDto,
  type UserContestsResponseDto,
  type UserContestItemDto,
  type AchievementBadgeDto,
  type UserRatingProfileDto,
  type RatingEventDto,
  type RecentSubmissionDto,
  type UserRewardSummaryDto,
} from "@skillhill/contracts";

interface ProfileViewProps {
  initialUsername?: string;
}

export function ProfileView({ initialUsername }: ProfileViewProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user: currentUser, refreshUser, setUser, isLoading: authLoading } = useAuth();

  // Determine target identifier:
  // When viewing own profile (neither initialUsername nor paramUser is provided),
  // strictly prioritize the authoritative authenticated user ID (currentUser.id)
  const paramUser = searchParams?.get("u") || searchParams?.get("username");
  const rawTarget =
    initialUsername ||
    paramUser ||
    currentUser?.id ||
    (currentUser as any)?.userId ||
    currentUser?.username;
  const targetIdentifier = rawTarget ? rawTarget.replace(/^@/, "") : "";

  const [activeTab, setActiveTab] = useState<
    "overview" | "solved" | "contests" | "rating" | "achievements" | "edit" | "kyc" | "security"
  >("overview");

  // Profile data state
  const [profile, setProfile] = useState<PublicProfileDto | null>(null);
  const [stats, setStats] = useState<UserStatsDto | null>(null);
  const [ratingProfile, setRatingProfile] = useState<UserRatingProfileDto | null>(null);
  const [contestsData, setContestsData] = useState<UserContestsResponseDto | null>(null);
  const [achievements, setAchievements] = useState<AchievementBadgeDto[]>([]);
  const [enrolledPlans, setEnrolledPlans] = useState<any[]>([]);
  const [rewardSummary, setRewardSummary] = useState<UserRewardSummaryDto | null>(null);
  const [recentSubmissions, setRecentSubmissions] = useState<RecentSubmissionDto[]>([]);

  // Solved problems pagination and filter state
  const [solvedData, setSolvedData] = useState<SolvedProblemsResponseDto>({
    problems: [],
    total: 0,
    page: 1,
    limit: 10,
    totalPages: 0,
  });
  const [solvedDifficulty, setSolvedDifficulty] = useState<"all" | "easy" | "medium" | "hard">("all");
  const [solvedSearch, setSolvedSearch] = useState("");
  const [solvedLoading, setSolvedLoading] = useState(false);

  // General loading & error state
  const [loading, setLoading] = useState(true);
  const [profileError, setProfileError] = useState<{
    title: string;
    message: string;
    type: "not_found" | "unauthorized" | "network_error" | "server_error";
  } | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  // Edit form state
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [username, setUsername] = useState("");
  const [bio, setBio] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [avatarUploadError, setAvatarUploadError] = useState<string | null>(null);
  const [profileMsg, setProfileMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [profileSaving, setProfileSaving] = useState(false);

  // KYC form state
  const [panNumber, setPanNumber] = useState("");
  const [bankAccountNumber, setBankAccountNumber] = useState("");
  const [bankIfsc, setBankIfsc] = useState("");
  const [upiId, setUpiId] = useState("");
  const [kycMsg, setKycMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [kycSaving, setKycSaving] = useState(false);

  // Password form state
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [passwordMsg, setPasswordMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [passwordSaving, setPasswordSaving] = useState(false);

  // Determine if viewing own profile
  const isOwner = Boolean(
    profile?.isOwner ||
      (currentUser &&
        profile &&
        (currentUser.id === profile.userId || currentUser.username === profile.username))
  );

  // Initial data loading
  useEffect(() => {
    if (authLoading) return;

    if (!targetIdentifier) {
      if (!currentUser) {
        router.push("/login");
      }
      return;
    }

    setLoading(true);
    setProfileError(null);

    const encodedTarget = encodeURIComponent(targetIdentifier);

    Promise.allSettled([
      apiClient<PublicProfileDto>(`/api/users/profile/${encodedTarget}`),
      apiClient<UserStatsDto>(`/api/users/profile/${encodedTarget}/stats`),
      apiClient<UserRatingProfileDto>(`/api/rating/user/${encodedTarget}`),
      apiClient<UserContestsResponseDto>(`/api/users/profile/${encodedTarget}/contests`),
      apiClient<AchievementBadgeDto[]>(`/api/users/profile/${encodedTarget}/achievements`),
      apiClient<SolvedProblemsResponseDto>(
        `/api/users/profile/${encodedTarget}/solved-problems?page=1&limit=10&difficulty=all`
      ),
    ])
      .then(async ([profRes, statsRes, ratingRes, contestsRes, achRes, solvedRes]) => {
        if (profRes.status === "fulfilled" && profRes.value.success) {
          const profData = profRes.value.data;
          setProfile(profData);
          setProfileError(null);
          setFirstName(profData.firstName || "");
          setLastName(profData.lastName || "");
          setUsername(profData.username || "");
          setBio(profData.bio || "");
          setAvatarUrl(profData.avatarUrl || "");

          // Check if owner to load private auxiliary data
          const ownerSession =
            profData.isOwner || (currentUser && currentUser.id === profData.userId);

          if (ownerSession) {
            Promise.allSettled([
              apiClient<any[]>("/api/study-plans/user/my"),
              apiClient<UserRewardSummaryDto>("/api/typing-rewards/summary"),
              apiClient<RecentSubmissionDto[]>("/api/submissions/user/recent?limit=20"),
            ]).then(([plansRes, rewardsRes, subsRes]) => {
              if (plansRes.status === "fulfilled" && plansRes.value.success) {
                setEnrolledPlans(plansRes.value.data);
              }
              if (rewardsRes.status === "fulfilled" && rewardsRes.value.success) {
                setRewardSummary(rewardsRes.value.data);
              }
              if (subsRes.status === "fulfilled" && subsRes.value.success) {
                setRecentSubmissions(subsRes.value.data);
              }
            });
          }
        } else {
          // Categorize error precisely instead of misattributing everything to "Player Not Found"
          const errorReason: any = profRes.status === "rejected" ? profRes.reason : null;
          const statusCode =
            errorReason?.statusCode ??
            (profRes.status === "fulfilled" && !profRes.value.success ? 404 : 0);
          const errorCode = errorReason?.code;
          const message = errorReason?.message;

          if (statusCode === 404 || errorCode === "NOT_FOUND") {
            setProfileError({
              title: "Player Not Found",
              message: message || "The player profile you requested does not exist or may have been deleted.",
              type: "not_found",
            });
          } else if (statusCode === 401 || errorCode === "UNAUTHORIZED") {
            setProfileError({
              title: "Session Expired",
              message: "Your session has expired. Please sign in again to view this profile.",
              type: "unauthorized",
            });
          } else if (errorCode === "NETWORK_ERROR" || statusCode === 0) {
            setProfileError({
              title: "Connection Error",
              message: message || "Unable to connect to SkillHill servers. Please check your network connection and try again.",
              type: "network_error",
            });
          } else {
            setProfileError({
              title: "Unable to Load Profile",
              message: message || "A server or database error occurred while loading this profile. Please try again later.",
              type: "server_error",
            });
          }
          return;
        }

        if (statsRes.status === "fulfilled" && statsRes.value.success) {
          setStats(statsRes.value.data);
        }
        if (ratingRes.status === "fulfilled" && ratingRes.value.success) {
          setRatingProfile(ratingRes.value.data);
        }
        if (contestsRes.status === "fulfilled" && contestsRes.value.success) {
          setContestsData(contestsRes.value.data);
        }
        if (achRes.status === "fulfilled" && achRes.value.success) {
          setAchievements(achRes.value.data);
        }
        if (solvedRes.status === "fulfilled" && solvedRes.value.success) {
          setSolvedData(solvedRes.value.data);
        }
      })
      .catch((err: any) => {
        const statusCode = err?.statusCode ?? 0;
        const errorCode = err?.code;
        if (statusCode === 404 || errorCode === "NOT_FOUND") {
          setProfileError({
            title: "Player Not Found",
            message: err?.message || "The player profile you requested does not exist or may have been deleted.",
            type: "not_found",
          });
        } else if (statusCode === 401 || errorCode === "UNAUTHORIZED") {
          setProfileError({
            title: "Session Expired",
            message: "Your session has expired. Please sign in again to view this profile.",
            type: "unauthorized",
          });
        } else if (errorCode === "NETWORK_ERROR" || statusCode === 0) {
          setProfileError({
            title: "Connection Error",
            message: err?.message || "Unable to connect to SkillHill servers. Please check your network connection and try again.",
            type: "network_error",
          });
        } else {
          setProfileError({
            title: "Unable to Load Profile",
            message: err?.message || "A server error occurred while loading this profile. Please try again later.",
            type: "server_error",
          });
        }
      })
      .finally(() => {
        setLoading(false);
      });
  }, [targetIdentifier, currentUser, authLoading, router, retryCount]);

  // Fetch solved problems with filters & pagination
  const fetchSolvedProblems = async (
    page: number,
    difficulty: "all" | "easy" | "medium" | "hard",
    search: string
  ) => {
    if (!profile) return;
    setSolvedLoading(true);
    try {
      const query = new URLSearchParams({
        page: page.toString(),
        limit: "10",
        difficulty,
      });
      if (search.trim()) {
        query.set("search", search.trim());
      }
      const res = await apiClient<SolvedProblemsResponseDto>(
        `/api/users/profile/${encodeURIComponent(profile.username || profile.userId)}/solved-problems?${query.toString()}`
      );
      if (res.success) {
        setSolvedData(res.data);
      }
    } catch {
      // Keep existing data on transient error
    } finally {
      setSolvedLoading(false);
    }
  };

  const handleDifficultyChange = (diff: "all" | "easy" | "medium" | "hard") => {
    setSolvedDifficulty(diff);
    fetchSolvedProblems(1, diff, solvedSearch);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchSolvedProblems(1, solvedDifficulty, solvedSearch);
  };

  const handlePageChange = (newPage: number) => {
    if (newPage < 1 || newPage > solvedData.totalPages) return;
    fetchSolvedProblems(newPage, solvedDifficulty, solvedSearch);
  };

  // Profile Edit Submission
  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg(null);
    setProfileSaving(true);

    try {
      await apiClient("/api/users/profile", {
        method: "PUT",
        body: JSON.stringify({ firstName, lastName, username, bio, avatarUrl }),
      });
      await refreshUser();
      if (profile) {
        setProfile({
          ...profile,
          firstName,
          lastName,
          username,
          displayName: `${firstName} ${lastName}`.trim() || username,
          bio,
          avatarUrl,
        });
      }
      setProfileMsg({ type: "success", text: "Profile details updated successfully." });
    } catch (err: any) {
      setProfileMsg({ type: "error", text: err.message || "Failed to update profile." });
    } finally {
      setProfileSaving(false);
    }
  };

  // Avatar Upload & Removal Handlers
  const handleAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setAvatarUploadError(null);

    // Client-side validation: format check
    const validTypes = ["image/jpeg", "image/png", "image/webp", "image/jpg"];
    if (!validTypes.includes(file.type.toLowerCase())) {
      setAvatarUploadError("Unsupported image format. Please select a JPEG, PNG, or WebP image.");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    // Client-side validation: size check (5 MB)
    const maxSize = 5 * 1024 * 1024;
    if (file.size > maxSize) {
      setAvatarUploadError(`Image file size (${(file.size / (1024 * 1024)).toFixed(2)} MB) exceeds the 5 MB limit.`);
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    setAvatarUploading(true);
    try {
      const formData = new FormData();
      formData.append("avatar", file);

      const res = await apiClient<{ user: any }>("/api/users/profile/avatar", {
        method: "POST",
        body: formData,
      });

      const updated = res.data.user;
      setUser(updated);
      setAvatarUrl(updated.avatarUrl || "");
      if (profile) {
        setProfile({
          ...profile,
          avatarUrl: updated.avatarUrl || "",
          customAvatarUrl: updated.customAvatarUrl,
        });
      }
      setProfileMsg({ type: "success", text: "Profile picture uploaded and updated successfully!" });
    } catch (err: any) {
      setAvatarUploadError(err.message || "Failed to upload profile picture.");
    } finally {
      setAvatarUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleRemoveAvatar = async () => {
    setAvatarUploadError(null);
    setAvatarUploading(true);
    try {
      const res = await apiClient<{ user: any }>("/api/users/profile/avatar", {
        method: "DELETE",
      });
      const updated = res.data.user;
      setUser(updated);
      setAvatarUrl(updated.avatarUrl || "");
      if (profile) {
        setProfile({
          ...profile,
          avatarUrl: updated.avatarUrl || "",
          customAvatarUrl: undefined,
        });
      }
      setProfileMsg({
        type: "success",
        text: "Custom profile picture removed. Reverted to account default.",
      });
    } catch (err: any) {
      setAvatarUploadError(err.message || "Failed to remove custom profile picture.");
    } finally {
      setAvatarUploading(false);
    }
  };

  // KYC Submission
  const handleKycSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setKycMsg(null);
    setKycSaving(true);

    try {
      await apiClient("/api/kyc", {
        method: "POST",
        body: JSON.stringify({
          panNumber: panNumber.trim().toUpperCase(),
          bankAccountNumber: bankAccountNumber.trim(),
          ifscCode: bankIfsc.trim().toUpperCase(),
          upiId: upiId.trim() ? upiId.trim() : undefined,
        }),
      });
      await refreshUser();
      setKycMsg({ type: "success", text: "KYC documents submitted for staff review." });
    } catch (err: any) {
      setKycMsg({ type: "error", text: err.message || "KYC submission failed." });
    } finally {
      setKycSaving(false);
    }
  };

  // Password Update Submission
  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordMsg(null);
    setPasswordSaving(true);

    try {
      await apiClient("/api/auth/change-password", {
        method: "PUT",
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setPasswordMsg({ type: "success", text: "Password changed successfully." });
      setCurrentPassword("");
      setNewPassword("");
    } catch (err: any) {
      setPasswordMsg({ type: "error", text: err.message || "Failed to change password." });
    } finally {
      setPasswordSaving(false);
    }
  };

  // Render achievement icon helper
  const renderAchievementIcon = (icon: string) => {
    switch (icon) {
      case "award":
        return <Award className="h-5 w-5 text-amber-400" />;
      case "trophy":
        return <Trophy className="h-5 w-5 text-orange-400" />;
      case "target":
        return <Target className="h-5 w-5 text-emerald-400" />;
      case "zap":
        return <Zap className="h-5 w-5 text-yellow-400" />;
      case "terminal":
        return <Terminal className="h-5 w-5 text-sky-400" />;
      case "coins":
        return <Coins className="h-5 w-5 text-amber-400" />;
      case "book-open":
        return <BookOpen className="h-5 w-5 text-blue-400" />;
      case "flame":
        return <Flame className="h-5 w-5 text-orange-500" />;
      default:
        return <CheckCircle2 className="h-5 w-5 text-orange-400" />;
    }
  };

  // Loading skeleton state
  if (loading || authLoading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
        <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3">
          <div className="h-9 w-9 animate-spin rounded-full border-2 border-orange-500 border-t-transparent" />
          <p className="text-xs font-mono text-zinc-500 tracking-wide">
            Loading player profile &amp; competitive identity...
          </p>
        </div>
      </div>
    );
  }

  // Error state
  if (profileError || !profile) {
    const errorTitle = profileError?.title || "Player Not Found";
    const errorDesc =
      profileError?.message ||
      "The player profile you requested does not exist or may have been deleted.";
    const isNetworkOrServer =
      profileError?.type === "network_error" || profileError?.type === "server_error";
    const isUnauthorized = profileError?.type === "unauthorized";

    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-8 space-y-4">
          <div
            className={cn(
              "mx-auto flex h-14 w-14 items-center justify-center rounded-full border",
              isNetworkOrServer
                ? "bg-amber-950/40 border-amber-500/30 text-amber-400"
                : isUnauthorized
                ? "bg-blue-950/40 border-blue-500/30 text-blue-400"
                : "bg-red-950/40 border-red-500/30 text-red-400"
            )}
          >
            <AlertCircle className="h-7 w-7" />
          </div>
          <h2 className="text-lg font-bold text-white">{errorTitle}</h2>
          <p className="text-xs text-zinc-400 max-w-md mx-auto">{errorDesc}</p>
          <div className="pt-2 flex justify-center gap-3">
            {isNetworkOrServer ? (
              <Button
                variant="primary"
                size="sm"
                className="text-xs"
                onClick={() => setRetryCount((c) => c + 1)}
              >
                Retry
              </Button>
            ) : isUnauthorized ? (
              <Link href="/login">
                <Button variant="primary" size="sm" className="text-xs">
                  Sign In
                </Button>
              </Link>
            ) : (
              <>
                <Link href="/dashboard">
                  <Button variant="secondary" size="sm" className="text-xs">
                    Back to Dashboard
                  </Button>
                </Link>
                <Link href="/leaderboard">
                  <Button variant="primary" size="sm" className="text-xs">
                    Browse Leaderboard
                  </Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  const isRatedPlayer = (profile.ratedContestCount || 0) > 0;
  const divisionTier = profile.division || "Intermediate";
  const tierConfig = DIVISION_THRESHOLDS[divisionTier] || DIVISION_THRESHOLDS.Intermediate;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 space-y-6">
      {/* 1. Profile Header Hero */}
      <div className="rounded-2xl border border-zinc-800 bg-gradient-to-b from-zinc-900/90 to-zinc-950/90 p-6 sm:p-8 backdrop-blur-sm shadow-xl">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex flex-col sm:flex-row items-center sm:items-start gap-5">
            {/* Avatar or Initials */}
            <div className="relative">
              <UserAvatar
                src={profile.avatarUrl}
                name={profile.displayName || profile.username}
                size="xl"
                className="h-20 w-20 border-2 border-orange-500/40 shadow-lg text-2xl"
              />
              {isRatedPlayer && (
                <div
                  className="absolute -bottom-1 -right-1 rounded-full p-1 bg-zinc-950 border border-orange-500/50 shadow-md"
                  title={`Division: ${tierConfig.label}`}
                >
                  <Trophy className="h-3.5 w-3.5 text-orange-400" />
                </div>
              )}
            </div>

            {/* Identity & Bio */}
            <div className="text-center sm:text-left space-y-1.5">
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
                <h1 className="text-2xl font-extrabold text-white tracking-tight">
                  {profile.displayName || profile.username}
                </h1>

                {/* Division Badge */}
                {isRatedPlayer ? (
                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-xs font-semibold border ${tierConfig.color} shadow-sm`}
                  >
                    <Shield className="h-3.5 w-3.5" />
                    <span>{tierConfig.label} Division</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium border border-zinc-700 bg-zinc-800/60 text-zinc-400">
                    <Shield className="h-3 w-3 text-zinc-500" />
                    <span>Unrated</span>
                  </span>
                )}

                {/* Owner Indicator / KYC Badge */}
                {isOwner && currentUser?.kycStatus && (
                  <Badge
                    variant={
                      currentUser.kycStatus === "verified"
                        ? "success"
                        : currentUser.kycStatus === "pending"
                        ? "warning"
                        : "default"
                    }
                    className="text-[10px] uppercase font-mono"
                  >
                    KYC {currentUser.kycStatus}
                  </Badge>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3 text-xs font-mono text-zinc-400">
                <span className="text-zinc-300">@{profile.username}</span>
                <span>•</span>
                <span className="flex items-center gap-1 text-zinc-400">
                  <Calendar className="h-3.5 w-3.5 text-zinc-500" />
                  Joined{" "}
                  {new Date(profile.createdAt).toLocaleDateString(undefined, {
                    month: "short",
                    year: "numeric",
                  })}
                </span>
                {isOwner && profile.email && (
                  <>
                    <span>•</span>
                    <span className="text-zinc-500">{profile.email}</span>
                  </>
                )}
              </div>

              {/* Bio */}
              {profile.bio && (
                <p className="text-xs text-zinc-300 max-w-xl pt-1 leading-relaxed whitespace-pre-line font-sans">
                  {profile.bio}
                </p>
              )}
            </div>
          </div>

          {/* Quick Metrics / Rating Box */}
          <div className="flex flex-col sm:items-end justify-center gap-2 border-t sm:border-t-0 sm:border-l border-zinc-800 pt-4 sm:pt-0 sm:pl-6 text-center sm:text-right">
            <div>
              <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 block">
                Competitive Rating
              </span>
              <div className="flex items-baseline justify-center sm:justify-end gap-2 mt-0.5">
                <span className="text-3xl font-extrabold text-white font-mono tracking-tight">
                  {isRatedPlayer ? profile.competitiveRating : "—"}
                </span>
                {isRatedPlayer && (
                  <span className="text-xs font-mono text-zinc-400">
                    Peak:{" "}
                    <span className="text-zinc-200 font-semibold">{profile.highestRating}</span>
                  </span>
                )}
              </div>
            </div>

            <div className="text-[11px] font-mono text-zinc-400">
              {isRatedPlayer ? (
                <span>
                  {profile.ratedContestCount} rated contest
                  {profile.ratedContestCount === 1 ? "" : "s"} completed
                </span>
              ) : (
                <span className="text-amber-400/90 text-[11px]">
                  Play 1 rated contest to establish rank
                </span>
              )}
            </div>

            {isOwner && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setActiveTab("edit")}
                className="mt-2 text-xs border-zinc-700 hover:border-orange-500 hover:text-orange-400"
              >
                Edit Profile
              </Button>
            )}
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="mt-8 flex items-center gap-1.5 overflow-x-auto scrollbar-none border-t border-zinc-800/80 pt-4 pb-1">
          <Button
            variant={activeTab === "overview" ? "primary" : "ghost"}
            size="sm"
            onClick={() => setActiveTab("overview")}
            className="text-xs shrink-0"
          >
            Overview
          </Button>
          <Button
            variant={activeTab === "solved" ? "primary" : "ghost"}
            size="sm"
            onClick={() => setActiveTab("solved")}
            className="text-xs flex items-center gap-1.5 shrink-0"
          >
            <Code2 className="h-3.5 w-3.5" />
            Solved Problems
            {stats && (
              <span className="ml-1 rounded-full bg-zinc-800 px-1.5 py-0.2 text-[10px] font-mono">
                {stats.solvedCount}
              </span>
            )}
          </Button>
          <Button
            variant={activeTab === "contests" ? "primary" : "ghost"}
            size="sm"
            onClick={() => setActiveTab("contests")}
            className="text-xs flex items-center gap-1.5 shrink-0"
          >
            <Trophy className="h-3.5 w-3.5" />
            Contest Activity
          </Button>
          <Button
            variant={activeTab === "rating" ? "primary" : "ghost"}
            size="sm"
            onClick={() => setActiveTab("rating")}
            className="text-xs flex items-center gap-1.5 shrink-0"
          >
            <Layers className="h-3.5 w-3.5" />
            Rating History
          </Button>
          <Button
            variant={activeTab === "achievements" ? "primary" : "ghost"}
            size="sm"
            onClick={() => setActiveTab("achievements")}
            className="text-xs flex items-center gap-1.5 shrink-0"
          >
            <Award className="h-3.5 w-3.5" />
            Achievements
            {achievements.length > 0 && (
              <span className="ml-1 rounded-full bg-zinc-800 px-1.5 py-0.2 text-[10px] font-mono">
                {achievements.filter((a) => a.isUnlocked).length}/{achievements.length}
              </span>
            )}
          </Button>

          {isOwner && (
            <>
              <Button
                variant={activeTab === "edit" ? "primary" : "ghost"}
                size="sm"
                onClick={() => setActiveTab("edit")}
                className="text-xs shrink-0"
              >
                Edit Account
              </Button>
              <Button
                variant={activeTab === "kyc" ? "primary" : "ghost"}
                size="sm"
                onClick={() => setActiveTab("kyc")}
                className="text-xs shrink-0"
              >
                KYC Compliance
              </Button>
              <Button
                variant={activeTab === "security" ? "primary" : "ghost"}
                size="sm"
                onClick={() => setActiveTab("security")}
                className="text-xs shrink-0"
              >
                Security
              </Button>
            </>
          )}
        </div>
      </div>

      {/* 2. TAB: Overview */}
      {activeTab === "overview" && (
        <div className="space-y-6">
          {/* Summary Stat Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Unique Problems Solved"
              value={(stats?.solvedCount ?? 0).toString()}
              hint={`${stats?.acceptedSubmissions ?? 0} accepted submissions`}
              icon={<CheckCircle className="h-4 w-4 text-emerald-400" />}
            />
            <StatCard
              label="Total Submissions"
              value={(stats?.totalSubmissions ?? 0).toString()}
              hint="Sandbox evaluations"
              icon={<Code2 className="h-4 w-4 text-orange-400" />}
            />
            <StatCard
              label="Acceptance Rate"
              value={`${stats?.acceptanceRate ?? 0}%`}
              hint="Accepted vs total submissions"
              icon={<Trophy className="h-4 w-4 text-amber-400" />}
            />
            <StatCard
              label="Division & Standing"
              value={isRatedPlayer ? tierConfig.label : "Unrated"}
              hint={
                isRatedPlayer
                  ? `${profile.competitiveRating} Elo rating`
                  : "0 official rated contests"
              }
              icon={<ShieldCheck className="h-4 w-4 text-sky-400" />}
            />
          </div>

          {/* Difficulty Mastery Breakdown */}
          <Card className="border-zinc-800 bg-zinc-900/60 p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xs font-bold text-zinc-300 uppercase tracking-wider font-mono">
                Difficulty Mastery
              </h2>
              <span className="text-xs font-mono text-zinc-500">
                {stats?.solvedCount ?? 0} Unique Problems Solved
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="rounded-xl border border-emerald-900/50 bg-emerald-950/20 p-4">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-semibold text-emerald-400 uppercase tracking-wider">
                    Easy
                  </span>
                  <span className="text-2xl font-bold text-white font-mono">
                    {stats?.difficultyBreakdown.easy ?? 0}
                  </span>
                </div>
                <p className="text-[11px] text-zinc-400">Fundamental algorithmic patterns solved</p>
              </div>

              <div className="rounded-xl border border-amber-900/50 bg-amber-950/20 p-4">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-semibold text-amber-400 uppercase tracking-wider">
                    Medium
                  </span>
                  <span className="text-2xl font-bold text-white font-mono">
                    {stats?.difficultyBreakdown.medium ?? 0}
                  </span>
                </div>
                <p className="text-[11px] text-zinc-400">Intermediate data structures &amp; graphs</p>
              </div>

              <div className="rounded-xl border border-red-900/50 bg-red-950/20 p-4">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-semibold text-red-400 uppercase tracking-wider">
                    Hard
                  </span>
                  <span className="text-2xl font-bold text-white font-mono">
                    {stats?.difficultyBreakdown.hard ?? 0}
                  </span>
                </div>
                <p className="text-[11px] text-zinc-400">Advanced competitive problems</p>
              </div>
            </div>
          </Card>

          {/* Rating Progression Snippet */}
          <Card className="border-zinc-800 bg-zinc-900/60 p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <div className="flex items-center gap-2">
                <Trophy className="h-5 w-5 text-orange-400" />
                <h2 className="text-sm font-bold text-white">Competitive Progression</h2>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setActiveTab("rating")}
                className="text-xs font-mono text-orange-400 hover:text-orange-300"
              >
                View Full Chart →
              </Button>
            </div>

            {ratingProfile?.recentEvents && ratingProfile.recentEvents.length >= 2 ? (
              <div className="rounded-xl border border-zinc-800/80 bg-zinc-950/80 p-4">
                <svg className="w-full h-28" viewBox="0 0 500 100" preserveAspectRatio="none">
                  <defs>
                    <linearGradient id="ratingLineGradOverview" x1="0" y1="0" x2="1" y2="0">
                      <stop offset="0%" stopColor="#f97316" />
                      <stop offset="100%" stopColor="#fbbf24" />
                    </linearGradient>
                  </defs>
                  {(() => {
                    const events = ratingProfile.recentEvents;
                    const ratings = events.map((e) => e.newRating);
                    const minR = Math.min(...ratings, 1000);
                    const maxR = Math.max(...ratings, 1400);
                    const range = Math.max(1, maxR - minR);

                    const points = events
                      .map((e, idx) => {
                        const x = 20 + (idx * 460) / (events.length - 1);
                        const y = 85 - ((e.newRating - minR) / range) * 70;
                        return `${x},${y}`;
                      })
                      .join(" ");

                    return (
                      <>
                        <polyline
                          fill="none"
                          stroke="url(#ratingLineGradOverview)"
                          strokeWidth="2.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          points={points}
                        />
                        {events.map((e, idx) => {
                          const x = 20 + (idx * 460) / (events.length - 1);
                          const y = 85 - ((e.newRating - minR) / range) * 70;
                          return (
                            <g key={e.id || idx}>
                              <circle
                                cx={x}
                                cy={y}
                                r="4"
                                fill="#f97316"
                                stroke="#000"
                                strokeWidth="1.5"
                              />
                              <text
                                x={x}
                                y={y - 8}
                                fontSize="9"
                                fontFamily="monospace"
                                fill="#d4d4d8"
                                textAnchor="middle"
                              >
                                {e.newRating}
                              </text>
                            </g>
                          );
                        })}
                      </>
                    );
                  })()}
                </svg>
              </div>
            ) : (
              <div className="rounded-xl border border-zinc-800/80 bg-zinc-950/40 p-6 text-center text-xs text-zinc-500 font-mono space-y-1">
                <p className="text-zinc-400">
                  {isRatedPlayer
                    ? `Current Rating: ${profile.competitiveRating}`
                    : "No official rated contests played yet."}
                </p>
                <p>
                  Compete in official rated tournaments to establish and track your rating progression.
                </p>
              </div>
            )}
          </Card>

          {/* Enrolled Study Plans (Owner Only) */}
          {isOwner && enrolledPlans.length > 0 && (
            <Card className="border-zinc-800 bg-zinc-900/60 p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
                <div className="flex items-center gap-2">
                  <BookOpen className="h-5 w-5 text-orange-400" />
                  <h2 className="text-sm font-bold text-white">Active Study Plans</h2>
                </div>
                <Link
                  href="/study-plans"
                  className="text-xs font-mono text-orange-400 hover:underline"
                >
                  Browse Curricula
                </Link>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {enrolledPlans.map((plan: any) => (
                  <div
                    key={plan.id}
                    className="rounded-xl border border-zinc-800 bg-zinc-950/80 p-4 space-y-2 hover:border-zinc-700 transition-colors"
                  >
                    <div className="flex items-center justify-between">
                      <Link href={`/study-plans/${plan.planSlug}`}>
                        <h3 className="text-sm font-bold text-white hover:text-orange-400 transition-colors">
                          {plan.planTitle}
                        </h3>
                      </Link>
                      {plan.dailyGoalStreak > 0 && (
                        <span className="flex items-center gap-1 text-[11px] font-mono text-amber-400 bg-amber-950/40 px-2 py-0.5 rounded border border-amber-500/30">
                          <Flame className="w-3 h-3 text-orange-500" />
                          {plan.dailyGoalStreak} Day Streak
                        </span>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs font-mono text-zinc-400">
                        <span>
                          {plan.solvedProblemIds?.length || 0} of {plan.totalProblems} Solved
                        </span>
                        <span className="text-orange-400 font-bold">{plan.progressPercent}%</span>
                      </div>
                      <div className="h-1.5 w-full bg-zinc-800 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-orange-500 to-amber-400"
                          style={{ width: `${plan.progressPercent}%` }}
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* Typing Rewards Summary (Owner Only) */}
          {isOwner && rewardSummary && (
            <Card className="border-zinc-800 bg-gradient-to-r from-zinc-900 via-zinc-900 to-zinc-950 p-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-400">
                    <Coins className="h-6 w-6" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-white flex items-center gap-2">
                      Typing Speed Rewards
                      <Badge
                        variant="outline"
                        className="text-[10px] text-amber-400 border-amber-500/30"
                      >
                        Active
                      </Badge>
                    </h2>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      Available Balance:{" "}
                      <span className="font-mono font-bold text-amber-400">
                        {rewardSummary.availablePoints} pts
                      </span>{" "}
                      (≈{" "}
                      <span className="font-mono font-bold text-emerald-400">
                        ₹{rewardSummary.estimatedRupees.toFixed(2)}
                      </span>
                      )
                    </p>
                  </div>
                </div>
                <Link href="/typing-test">
                  <Button
                    size="sm"
                    className="bg-[#FF5722] hover:bg-[#E64A19] text-white text-xs flex items-center gap-1.5"
                  >
                    <Coins className="h-3.5 w-3.5" />
                    Speed Test &amp; Rewards
                  </Button>
                </Link>
              </div>
            </Card>
          )}

          {/* Recent Solved Highlights */}
          <Card className="border-zinc-800 bg-zinc-900/60 p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <div className="flex items-center gap-2">
                <Code2 className="h-5 w-5 text-orange-400" />
                <h2 className="text-sm font-bold text-white">Recently Solved Problems</h2>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setActiveTab("solved")}
                className="text-xs font-mono text-orange-400 hover:text-orange-300"
              >
                Browse All ({stats?.solvedCount ?? 0}) →
              </Button>
            </div>

            {solvedData.problems.length === 0 ? (
              <div className="py-8 text-center text-xs text-zinc-500 font-mono">
                No problems solved yet. Start coding in the practice arena.
              </div>
            ) : (
              <div className="divide-y divide-zinc-800/80">
                {solvedData.problems.slice(0, 5).map((prob) => (
                  <div
                    key={prob.problemId}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <Link
                          href={`/problems/${prob.slug}`}
                          className="text-sm font-medium text-white hover:text-orange-400 transition-colors"
                        >
                          {prob.title}
                        </Link>
                        <Badge
                          variant={
                            prob.difficulty === "easy"
                              ? "success"
                              : prob.difficulty === "medium"
                              ? "warning"
                              : "danger"
                          }
                          className="text-[10px] uppercase font-mono"
                        >
                          {prob.difficulty}
                        </Badge>
                      </div>
                      {prob.tags && prob.tags.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {prob.tags.slice(0, 3).map((tag) => (
                            <span
                              key={tag}
                              className="text-[10px] font-mono text-zinc-400 bg-zinc-800/60 px-2 py-0.5 rounded"
                            >
                              #{tag}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="text-xs font-mono text-zinc-500">
                      Solved on {new Date(prob.firstSolvedAt).toLocaleDateString()}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* 3. TAB: Solved Problems (Full Catalogue with Filters & Pagination) */}
      {activeTab === "solved" && (
        <Card className="border-zinc-800 bg-zinc-900/60">
          <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-zinc-800 pb-4">
            <div>
              <CardTitle className="text-base font-bold text-white flex items-center gap-2">
                <Code2 className="h-5 w-5 text-orange-400" />
                Solved Problem Catalogue
              </CardTitle>
              <CardDescription className="text-xs text-zinc-400">
                Authoritative unique problems solved with accepted test verdicts
              </CardDescription>
            </div>

            {/* Filter controls */}
            <div className="flex flex-wrap items-center gap-2.5">
              <form onSubmit={handleSearchSubmit} className="relative">
                <Input
                  type="text"
                  placeholder="Search problem or tag..."
                  value={solvedSearch}
                  onChange={(e) => setSolvedSearch(e.target.value)}
                  className="h-8 w-48 bg-zinc-950 border-zinc-800 text-xs pl-7 pr-2"
                />
                <Search className="h-3.5 w-3.5 text-zinc-500 absolute left-2 top-2.5" />
              </form>

              <div className="flex rounded-lg border border-zinc-800 bg-zinc-950 p-0.5">
                {(["all", "easy", "medium", "hard"] as const).map((diff) => (
                  <button
                    key={diff}
                    onClick={() => handleDifficultyChange(diff)}
                    className={`px-2.5 py-1 text-xs font-mono uppercase rounded-md transition-colors ${
                      solvedDifficulty === diff
                        ? "bg-orange-500/20 text-orange-400 font-bold"
                        : "text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    {diff}
                  </button>
                ))}
              </div>
            </div>
          </CardHeader>

          <CardContent className="pt-4">
            {solvedLoading ? (
              <div className="py-12 text-center text-xs text-zinc-500 font-mono">
                Filtering solved problems...
              </div>
            ) : solvedData.problems.length === 0 ? (
              <div className="py-12 text-center text-xs text-zinc-500 font-mono space-y-2">
                <p>No solved problems matching the criteria.</p>
                {solvedSearch && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setSolvedSearch("");
                      fetchSolvedProblems(1, solvedDifficulty, "");
                    }}
                    className="text-xs text-orange-400"
                  >
                    Clear Search
                  </Button>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                <div className="divide-y divide-zinc-800/80">
                  <div className="hidden sm:grid grid-cols-12 bg-zinc-950/80 px-3 py-2 text-[10px] font-mono text-zinc-500 uppercase border-b border-zinc-800">
                    <span className="col-span-6">Problem</span>
                    <span className="col-span-2 text-center">Difficulty</span>
                    <span className="col-span-2 text-center">Tags</span>
                    <span className="col-span-2 text-right">First Solved</span>
                  </div>

                  {solvedData.problems.map((item) => (
                    <div
                      key={item.problemId}
                      className="grid grid-cols-1 sm:grid-cols-12 items-center gap-2 py-3 px-3 hover:bg-zinc-900/90 transition-colors text-xs font-mono"
                    >
                      <div className="sm:col-span-6 font-sans font-medium text-zinc-200">
                        <Link
                          href={`/problems/${item.slug}`}
                          className="hover:text-orange-400 transition-colors flex items-center gap-2"
                        >
                          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                          <span>{item.title}</span>
                        </Link>
                      </div>

                      <div className="sm:col-span-2 sm:text-center">
                        <Badge
                          variant={
                            item.difficulty === "easy"
                              ? "success"
                              : item.difficulty === "medium"
                              ? "warning"
                              : "danger"
                          }
                          className="text-[10px] uppercase font-mono"
                        >
                          {item.difficulty}
                        </Badge>
                      </div>

                      <div className="sm:col-span-2 sm:text-center text-zinc-400 text-[11px] truncate">
                        {item.tags && item.tags.length > 0 ? (
                          <span>{item.tags.join(", ")}</span>
                        ) : (
                          <span className="text-zinc-600">—</span>
                        )}
                      </div>

                      <div className="sm:col-span-2 sm:text-right text-zinc-500 text-[11px]">
                        {new Date(item.firstSolvedAt).toLocaleDateString()}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Pagination */}
                {solvedData.totalPages > 1 && (
                  <div className="flex items-center justify-between border-t border-zinc-800 pt-3 text-xs font-mono text-zinc-400">
                    <span>
                      Page {solvedData.page} of {solvedData.totalPages} ({solvedData.total} total
                      problems)
                    </span>
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={solvedData.page <= 1}
                        onClick={() => handlePageChange(solvedData.page - 1)}
                        className="text-xs h-7 px-2 border-zinc-800"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                        Previous
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={solvedData.page >= solvedData.totalPages}
                        onClick={() => handlePageChange(solvedData.page + 1)}
                        className="text-xs h-7 px-2 border-zinc-800"
                      >
                        Next
                        <ChevronRight className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* 4. TAB: Contests Activity (Ongoing, Upcoming, Recent, Virtual) */}
      {activeTab === "contests" && (
        <div className="space-y-6">
          {/* Ongoing Contests */}
          {contestsData?.ongoing && contestsData.ongoing.length > 0 && (
            <Card className="border-orange-500/40 bg-zinc-900/80 p-5 space-y-3 shadow-lg shadow-orange-950/20">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="h-2.5 w-2.5 rounded-full bg-emerald-500 animate-pulse" />
                  <h3 className="text-sm font-bold text-white uppercase tracking-wider font-mono">
                    Live Ongoing Contests
                  </h3>
                </div>
                <Badge variant="success" className="text-[10px] uppercase font-mono">
                  Arena Active
                </Badge>
              </div>

              <div className="space-y-3">
                {contestsData.ongoing.map((c) => (
                  <div
                    key={c.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-orange-500/30 bg-zinc-950/80 p-4"
                  >
                    <div>
                      <h4 className="text-sm font-bold text-white">{c.title}</h4>
                      <p className="text-xs font-mono text-zinc-400 mt-0.5">
                        Ends: {new Date(c.endTime).toLocaleTimeString()} ({c.durationMinutes} mins
                        total)
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <Link href={`/contests/${c.slug}`}>
                        <Button
                          variant="primary"
                          size="sm"
                          className="text-xs bg-[#FF5722] hover:bg-[#E64A19]"
                        >
                          Enter Contest Arena →
                        </Button>
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* Upcoming Contests */}
          <Card className="border-zinc-800 bg-zinc-900/60 p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <div className="flex items-center gap-2">
                <Clock className="h-5 w-5 text-sky-400" />
                <h3 className="text-sm font-bold text-white">Upcoming Tournaments</h3>
              </div>
              <Link href="/contests" className="text-xs font-mono text-orange-400 hover:underline">
                View All Contests
              </Link>
            </div>

            {contestsData?.upcoming && contestsData.upcoming.length > 0 ? (
              <div className="space-y-3">
                {contestsData.upcoming.map((c) => (
                  <div
                    key={c.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950/60 p-4 hover:border-zinc-700 transition-colors"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <h4 className="text-sm font-bold text-white">{c.title}</h4>
                        {c.isRegistered ? (
                          <Badge variant="success" className="text-[10px] uppercase font-mono">
                            Registered
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-[10px] uppercase font-mono">
                            Available
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs font-mono text-zinc-400">
                        Starts: {new Date(c.startTime).toLocaleDateString()}{" "}
                        {new Date(c.startTime).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}{" "}
                        · {c.durationMinutes} minutes
                      </p>
                    </div>

                    <Link href={`/contests/${c.slug}`}>
                      <Button variant="secondary" size="sm" className="text-xs">
                        {c.isRegistered ? "View Details" : "Register"}
                      </Button>
                    </Link>
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-8 text-center text-xs text-zinc-500 font-mono">
                No upcoming registered contests. Check the contest catalog to enroll.
              </div>
            )}
          </Card>

          {/* Recent Official Contests */}
          <Card className="border-zinc-800 bg-zinc-900/60 p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <div className="flex items-center gap-2">
                <Trophy className="h-5 w-5 text-amber-400" />
                <h3 className="text-sm font-bold text-white">Recent Rated Contests</h3>
              </div>
              <span className="text-xs font-mono text-zinc-500">
                {contestsData?.recent?.length ?? 0} Contests
              </span>
            </div>

            {contestsData?.recent && contestsData.recent.length > 0 ? (
              <div className="overflow-x-auto scrollbar-none">
                <div className="min-w-[460px] divide-y divide-zinc-800">
                  <div className="grid grid-cols-12 bg-zinc-950/80 px-3 py-2 text-[10px] font-mono text-zinc-500 uppercase border-b border-zinc-800">
                    <span className="col-span-5">Contest</span>
                    <span className="col-span-2 text-center">Date</span>
                    <span className="col-span-2 text-center">Rank</span>
                    <span className="col-span-3 text-right">Score / Solved</span>
                  </div>
                  {contestsData.recent.map((c) => (
                    <div
                      key={c.id}
                      className="grid grid-cols-12 items-center gap-2 py-3 px-3 hover:bg-zinc-900/80 transition-colors text-xs font-mono"
                    >
                      <div className="col-span-5 font-sans font-medium text-white truncate">
                        <Link
                          href={`/contests/${c.slug}`}
                          className="hover:text-orange-400 transition-colors"
                        >
                          {c.title}
                        </Link>
                      </div>

                      <div className="col-span-2 text-center text-zinc-400 text-[11px]">
                        {new Date(c.endTime).toLocaleDateString()}
                      </div>

                      <div className="col-span-2 text-center">
                        {c.userRank ? (
                          <span className="font-bold text-amber-400">#{c.userRank}</span>
                        ) : (
                          <span className="text-zinc-600">—</span>
                        )}
                      </div>

                      <div className="col-span-3 text-right text-zinc-300">
                        {c.userScore !== undefined ? (
                          <span>
                            {c.userScore} pts{" "}
                            <span className="text-zinc-500">({c.solvedCount ?? 0} solved)</span>
                          </span>
                        ) : (
                          <span className="text-zinc-600">—</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="py-8 text-center text-xs text-zinc-500 font-mono">
                No official contest history recorded.
              </div>
            )}
          </Card>

          {/* Virtual Contest Sessions (Owner Only) */}
          {isOwner && contestsData?.virtualSessions && contestsData.virtualSessions.length > 0 && (
            <Card className="border-zinc-800 bg-zinc-900/60 p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
                <div className="flex items-center gap-2">
                  <History className="h-5 w-5 text-purple-400" />
                  <div>
                    <h3 className="text-sm font-bold text-white flex items-center gap-2">
                      Personal Virtual Sessions
                      <Badge variant="outline" className="text-[10px] text-purple-400 border-purple-500/30">
                        Private to Owner
                      </Badge>
                    </h3>
                  </div>
                </div>
              </div>

              <div className="divide-y divide-zinc-800">
                {contestsData.virtualSessions.map((v) => (
                  <div
                    key={v.sessionId}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-3 text-xs font-mono"
                  >
                    <div>
                      <p className="font-sans font-medium text-white">{v.contestTitle}</p>
                      <p className="text-[11px] text-zinc-500 mt-0.5">
                        Status: <span className="uppercase text-zinc-300">{v.status}</span> ·{" "}
                        {new Date(v.startTime).toLocaleDateString()}
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="text-zinc-400">
                        Score: <span className="text-white font-bold">{v.score}</span> (
                        {v.problemsSolved} solved)
                      </span>
                      <Link href={`/contests/${v.contestId}/virtual`}>
                        <Button variant="ghost" size="sm" className="text-xs h-7">
                          Resume / Review
                        </Button>
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      )}

      {/* 5. TAB: Rating History (SVG Progression & Event Log) */}
      {activeTab === "rating" && (
        <div className="space-y-6">
          <Card className="border-zinc-800 bg-zinc-900/60 p-6 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-800 pb-5">
              <div className="flex items-center gap-3.5">
                <div className="p-3 rounded-2xl bg-orange-500/10 border border-orange-500/20 text-orange-400">
                  <Trophy className="h-6 w-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-bold text-white">Competitive Elo Progression</h2>
                    <span
                      className={`text-[11px] font-mono px-2 py-0.5 rounded border ${tierConfig.color} font-semibold`}
                    >
                      {tierConfig.label} Division
                    </span>
                  </div>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Current:{" "}
                    <span className="font-mono font-bold text-white text-sm">
                      {isRatedPlayer ? profile.competitiveRating : "Unrated"}
                    </span>{" "}
                    · Peak:{" "}
                    <span className="font-mono text-zinc-300">
                      {isRatedPlayer ? profile.highestRating : "—"}
                    </span>{" "}
                    · Rated Contests:{" "}
                    <span className="font-mono text-zinc-300">
                      {profile.ratedContestCount ?? 0}
                    </span>
                  </p>
                </div>
              </div>

              <div className="text-right">
                <span className="text-[11px] font-mono text-zinc-500 block">System Integrity</span>
                <span className="text-xs text-zinc-400 font-mono">
                  Skill Hill Authoritative Elo
                </span>
              </div>
            </div>

            {/* SVG Rating Progression Chart */}
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs font-mono text-zinc-400">
                <span>Rating Progression Curve</span>
                <span className="text-zinc-500">Official Rated Contests</span>
              </div>

              {ratingProfile?.recentEvents && ratingProfile.recentEvents.length >= 2 ? (
                <div className="rounded-xl border border-zinc-800/80 bg-zinc-950/80 p-5">
                  <svg className="w-full h-36" viewBox="0 0 500 100" preserveAspectRatio="none">
                    <defs>
                      <linearGradient id="ratingLineGradFull" x1="0" y1="0" x2="1" y2="0">
                        <stop offset="0%" stopColor="#f97316" />
                        <stop offset="100%" stopColor="#fbbf24" />
                      </linearGradient>
                    </defs>
                    {(() => {
                      const events = ratingProfile.recentEvents;
                      const ratings = events.map((e) => e.newRating);
                      const minR = Math.min(...ratings, 1000);
                      const maxR = Math.max(...ratings, 1400);
                      const range = Math.max(1, maxR - minR);

                      const points = events
                        .map((e, idx) => {
                          const x = 25 + (idx * 450) / (events.length - 1);
                          const y = 85 - ((e.newRating - minR) / range) * 70;
                          return `${x},${y}`;
                        })
                        .join(" ");

                      return (
                        <>
                          <polyline
                            fill="none"
                            stroke="url(#ratingLineGradFull)"
                            strokeWidth="2.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            points={points}
                          />
                          {events.map((e, idx) => {
                            const x = 25 + (idx * 450) / (events.length - 1);
                            const y = 85 - ((e.newRating - minR) / range) * 70;
                            return (
                              <g key={e.id || idx}>
                                <circle
                                  cx={x}
                                  cy={y}
                                  r="4"
                                  fill="#f97316"
                                  stroke="#000"
                                  strokeWidth="1.5"
                                />
                                <text
                                  x={x}
                                  y={y - 8}
                                  fontSize="9"
                                  fontFamily="monospace"
                                  fill="#d4d4d8"
                                  textAnchor="middle"
                                >
                                  {e.newRating}
                                </text>
                              </g>
                            );
                          })}
                        </>
                      );
                    })()}
                  </svg>
                </div>
              ) : (
                <div className="rounded-xl border border-zinc-800/80 bg-zinc-950/40 p-8 text-center text-xs text-zinc-500 font-mono space-y-1.5">
                  <p className="text-zinc-300 font-semibold">
                    {isRatedPlayer
                      ? `Initial Rating: ${profile.competitiveRating}`
                      : "Unrated Competitor"}
                  </p>
                  <p className="max-w-md mx-auto text-zinc-500">
                    Rating events and visual progression curves are generated automatically upon
                    completing official rated tournaments.
                  </p>
                </div>
              )}
            </div>

            {/* Historical Rating Event Logs */}
            {ratingProfile?.recentEvents && ratingProfile.recentEvents.length > 0 && (
              <div className="border border-zinc-800 rounded-lg overflow-hidden bg-zinc-950/60 text-xs">
                <div className="overflow-x-auto scrollbar-none">
                  <div className="min-w-[460px]">
                    <div className="grid grid-cols-12 bg-zinc-900 px-3 py-2 text-[10px] font-mono text-zinc-500 uppercase">
                      <span className="col-span-5">Contest</span>
                      <span className="col-span-2 text-center">Rank</span>
                      <span className="col-span-2 text-center">Prev Rating</span>
                      <span className="col-span-3 text-right">Rating Delta / New</span>
                    </div>
                    <div className="divide-y divide-zinc-800">
                      {ratingProfile.recentEvents.map((ev: RatingEventDto) => {
                        const isPositive = ev.ratingChange >= 0;
                        return (
                          <div
                            key={ev.id}
                            className="grid grid-cols-12 items-center px-3 py-2.5 font-mono"
                          >
                            <span className="col-span-5 text-zinc-200 truncate">{ev.contestTitle}</span>
                            <span className="col-span-2 text-center text-zinc-400">#{ev.rank}</span>
                            <span className="col-span-2 text-center text-zinc-500">
                              {ev.previousRating}
                            </span>
                            <span className="col-span-3 text-right flex items-center justify-end gap-1.5">
                              <span className={isPositive ? "text-emerald-400" : "text-red-400"}>
                                {isPositive ? `+${ev.ratingChange}` : ev.ratingChange}
                              </span>
                              <span className="text-white font-bold font-mono">→ {ev.newRating}</span>
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* 6. TAB: Achievements (Authoritative Verified Badges) */}
      {activeTab === "achievements" && (
        <Card className="border-zinc-800 bg-zinc-900/60 p-6 space-y-6">
          <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
            <div>
              <CardTitle className="text-base font-bold text-white flex items-center gap-2">
                <Award className="h-5 w-5 text-amber-400" />
                Verified Coding Achievements
              </CardTitle>
              <CardDescription className="text-xs text-zinc-400">
                Badges unlocked authoritatively via real competitive and practice milestones
              </CardDescription>
            </div>
            <span className="text-xs font-mono text-zinc-400">
              {achievements.filter((a) => a.isUnlocked).length} / {achievements.length} Unlocked
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {achievements.map((badge) => (
              <div
                key={badge.id}
                className={`rounded-xl border p-4 transition-all ${
                  badge.isUnlocked
                    ? "border-amber-500/40 bg-zinc-950/90 shadow-md shadow-amber-950/10"
                    : "border-zinc-850 bg-zinc-950/40 opacity-60"
                }`}
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`p-2.5 rounded-xl border ${
                      badge.isUnlocked
                        ? "border-amber-500/30 bg-amber-500/10"
                        : "border-zinc-800 bg-zinc-900"
                    }`}
                  >
                    {renderAchievementIcon(badge.icon)}
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <h4
                        className={`text-sm font-bold ${
                          badge.isUnlocked ? "text-white" : "text-zinc-400"
                        }`}
                      >
                        {badge.title}
                      </h4>
                      {badge.isUnlocked && (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                      )}
                    </div>
                    <p className="text-xs text-zinc-400 leading-snug">{badge.description}</p>
                    {badge.progressText && (
                      <p className="text-[11px] font-mono text-orange-400/90 pt-1">
                        {badge.progressText}
                      </p>
                    )}
                    {badge.isUnlocked && badge.unlockedAt && (
                      <p className="text-[10px] font-mono text-zinc-500 pt-0.5">
                        Unlocked {new Date(badge.unlockedAt).toLocaleDateString()}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* 7. TAB: Edit Profile Details (Owner Only) */}
      {isOwner && activeTab === "edit" && (
        <Card className="border-zinc-800 bg-zinc-900/60">
          <CardHeader>
            <CardTitle className="text-lg font-bold text-white">Account Details</CardTitle>
            <CardDescription className="text-xs text-zinc-400">
              Update your display name, public username, bio, and avatar on SkillHill.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {profileMsg && (
              <div
                className={`mb-4 flex items-center gap-2 rounded-md border p-3 text-xs ${
                  profileMsg.type === "success"
                    ? "border-emerald-500/40 bg-emerald-950/40 text-emerald-300"
                    : "border-red-500/40 bg-red-950/40 text-red-300"
                }`}
              >
                {profileMsg.type === "success" ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : (
                  <AlertCircle className="h-4 w-4" />
                )}
                <span>{profileMsg.text}</span>
              </div>
            )}

            <form onSubmit={handleProfileSubmit} className="space-y-4 max-w-lg">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">First Name</label>
                  <Input
                    type="text"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    className="bg-zinc-950 border-zinc-800 text-white text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">Last Name</label>
                  <Input
                    type="text"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    className="bg-zinc-950 border-zinc-800 text-white text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">Username</label>
                <Input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="bg-zinc-950 border-zinc-800 text-white font-mono text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">Bio</label>
                <textarea
                  rows={3}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Competitive coder, algorithms enthusiast..."
                  className="w-full rounded-md border border-zinc-800 bg-zinc-950 p-2.5 text-xs text-white placeholder-zinc-600 focus:border-orange-500 focus:outline-none"
                  maxLength={300}
                />
                <span className="text-[10px] text-zinc-500 font-mono block text-right">
                  {bio.length}/300 characters
                </span>
              </div>

              {/* Profile Photo Management */}
              <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-4 space-y-3.5">
                <div className="flex items-center justify-between">
                  <div>
                    <label className="block text-xs font-semibold text-zinc-200">Profile Photo</label>
                    <p className="text-[11px] text-zinc-400">
                      Upload a custom photo (JPEG, PNG, WebP up to 5 MB) or use your provider avatar.
                    </p>
                  </div>
                  {currentUser?.customAvatarUrl ? (
                    <span className="rounded bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-400 border border-emerald-500/30">
                      Custom Avatar Active
                    </span>
                  ) : currentUser?.googleAvatarUrl ? (
                    <span className="rounded bg-blue-500/10 px-2 py-0.5 text-[10px] font-bold text-blue-400 border border-blue-500/30">
                      Google Photo
                    </span>
                  ) : currentUser?.githubAvatarUrl ? (
                    <span className="rounded bg-purple-500/10 px-2 py-0.5 text-[10px] font-bold text-purple-400 border border-purple-500/30">
                      GitHub Photo
                    </span>
                  ) : (
                    <span className="rounded bg-zinc-800 px-2 py-0.5 text-[10px] font-bold text-zinc-400 border border-zinc-700">
                      Default Initials
                    </span>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row items-center gap-4 pt-1">
                  <UserAvatar
                    src={avatarUrl || currentUser?.avatarUrl}
                    name={firstName || username || profile.displayName}
                    size="xl"
                    className="h-20 w-20 border-2 border-orange-500/40 shadow-lg text-2xl shrink-0"
                  />

                  <div className="flex-1 space-y-2 w-full">
                    <input
                      ref={fileInputRef}
                      type="file"
                      id="profile-avatar-file-input"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleAvatarFileChange}
                      className="hidden"
                    />

                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={avatarUploading}
                        onClick={() => fileInputRef.current?.click()}
                        className="text-xs font-semibold gap-1.5 border-orange-500/40 text-orange-400 hover:bg-orange-950/30"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        <span>{avatarUploading ? "Uploading..." : "Upload New Photo"}</span>
                      </Button>

                      {currentUser?.customAvatarUrl && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={avatarUploading}
                          onClick={handleRemoveAvatar}
                          className="text-xs font-semibold gap-1.5 border-zinc-700 text-zinc-400 hover:text-red-400 hover:border-red-500/50 hover:bg-red-950/20"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Remove Custom Photo</span>
                        </Button>
                      )}
                    </div>

                    {avatarUploadError && (
                      <p className="text-xs text-red-400 font-medium">{avatarUploadError}</p>
                    )}

                    <div className="pt-2">
                      <label className="block text-[11px] font-medium text-zinc-400 mb-1">
                        Or specify direct image URL:
                      </label>
                      <Input
                        type="url"
                        placeholder="https://example.com/avatar.png"
                        value={avatarUrl}
                        onChange={(e) => setAvatarUrl(e.target.value)}
                        className="bg-zinc-950 border-zinc-800 text-white text-xs"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  Email Address
                </label>
                <Input
                  type="email"
                  disabled
                  value={profile.email || currentUser?.email || ""}
                  className="bg-zinc-950/50 border-zinc-800 text-zinc-500 cursor-not-allowed text-xs"
                />
              </div>

              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={profileSaving}
                className="text-xs font-semibold"
              >
                {profileSaving ? "Saving Changes..." : "Save Changes"}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      {/* 8. TAB: KYC Verification (Owner Only) */}
      {isOwner && activeTab === "kyc" && (
        <Card className="border-zinc-800 bg-zinc-900/60">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-lg font-bold text-white">KYC Verification</CardTitle>
                <CardDescription className="text-xs text-zinc-400">
                  Submit PAN and payment details for regulatory compliance. PII is encrypted at rest
                  using AES-256.
                </CardDescription>
              </div>
              <Badge
                variant={
                  currentUser?.kycStatus === "verified"
                    ? "success"
                    : currentUser?.kycStatus === "pending"
                    ? "warning"
                    : "default"
                }
              >
                {currentUser?.kycStatus?.toUpperCase() || "UNVERIFIED"}
              </Badge>
            </div>
          </CardHeader>
          <CardContent>
            {kycMsg && (
              <div
                className={`mb-4 flex items-center gap-2 rounded-md border p-3 text-xs ${
                  kycMsg.type === "success"
                    ? "border-emerald-500/40 bg-emerald-950/40 text-emerald-300"
                    : "border-red-500/40 bg-red-950/40 text-red-300"
                }`}
              >
                {kycMsg.type === "success" ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : (
                  <AlertCircle className="h-4 w-4" />
                )}
                <span>{kycMsg.text}</span>
              </div>
            )}

            <form onSubmit={handleKycSubmit} className="space-y-4 max-w-lg">
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  PAN Card Number
                </label>
                <Input
                  type="text"
                  required
                  placeholder="ABCDE1234F"
                  maxLength={10}
                  value={panNumber}
                  onChange={(e) => setPanNumber(e.target.value.toUpperCase())}
                  className="bg-zinc-950 border-zinc-800 text-white font-mono uppercase text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  Bank Account Number
                </label>
                <Input
                  type="text"
                  required
                  placeholder="91234567890"
                  value={bankAccountNumber}
                  onChange={(e) => setBankAccountNumber(e.target.value)}
                  className="bg-zinc-950 border-zinc-800 text-white font-mono text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  Bank IFSC Code
                </label>
                <Input
                  type="text"
                  required
                  placeholder="SBIN0001234"
                  maxLength={11}
                  value={bankIfsc}
                  onChange={(e) => setBankIfsc(e.target.value.toUpperCase())}
                  className="bg-zinc-950 border-zinc-800 text-white font-mono uppercase text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  UPI ID (Optional)
                </label>
                <Input
                  type="text"
                  placeholder="player@upi"
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  className="bg-zinc-950 border-zinc-800 text-white font-mono text-xs"
                />
              </div>

              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={kycSaving}
                className="text-xs font-semibold"
              >
                {kycSaving ? "Submitting Documents..." : "Submit KYC for Review"}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      {/* 9. TAB: Security & Password (Owner Only) */}
      {isOwner && activeTab === "security" && (
        <Card className="border-zinc-800 bg-zinc-900/60">
          <CardHeader>
            <CardTitle className="text-lg font-bold text-white">Security &amp; Password</CardTitle>
            <CardDescription className="text-xs text-zinc-400">
              Update your account password to protect your submissions and contest rankings.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {passwordMsg && (
              <div
                className={`mb-4 flex items-center gap-2 rounded-md border p-3 text-xs ${
                  passwordMsg.type === "success"
                    ? "border-emerald-500/40 bg-emerald-950/40 text-emerald-300"
                    : "border-red-500/40 bg-red-950/40 text-red-300"
                }`}
              >
                {passwordMsg.type === "success" ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : (
                  <AlertCircle className="h-4 w-4" />
                )}
                <span>{passwordMsg.text}</span>
              </div>
            )}

            <form onSubmit={handlePasswordSubmit} className="space-y-4 max-w-lg">
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  Current Password
                </label>
                <PasswordInput
                  required
                  placeholder="••••••••••••"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="bg-zinc-950 border-zinc-800 text-white text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  New Password (min 8 characters)
                </label>
                <PasswordInput
                  required
                  placeholder="••••••••••••"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="bg-zinc-950 border-zinc-800 text-white text-xs"
                />
              </div>

              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={passwordSaving}
                className="text-xs font-semibold"
              >
                {passwordSaving ? "Updating Password..." : "Update Password"}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
