import { Types } from "mongoose";
import { User, IUser } from "../auth/models/user.model.js";
import { Submission } from "../submissions/models/submission.model.js";
import { Problem } from "../problems/models/problem.model.js";
import { Contest } from "../contests/models/contest.model.js";
import { RatingEvent } from "../rating/models/rating-event.model.js";
import { StudyPlanEnrollment } from "../study-plans/models/study-plan-enrollment.model.js";
import { VirtualContestSession } from "../contests/models/virtual-contest-session.model.js";
import { TypingAttempt } from "../typing-test/models/typing-attempt.model.js";
import {
  getDivisionFromRating,
  type PublicProfileDto,
  type SolvedProblemsResponseDto,
  type SolvedProblemsQuery,
  type UserContestsResponseDto,
  type AchievementBadgeDto,
  type UserStatsDto,
} from "@skillhill/contracts";
import { NotFoundError, BadRequestError } from "../../middleware/error-handler.js";
import { generateUniqueUsername } from "../auth/utils/username.utils.js";
import sharp from "sharp";
import { getEffectiveAvatar, detectImageType } from "../auth/utils/avatar.utils.js";
import { getAvatarStorageAdapter, isCustomAvatarStorageActive } from "./storage/avatar-storage.js";
import { getEnv } from "../../config/env.js";
import { toUserProfileDto } from "../auth/services/auth.service.js";
import type { UserProfileDto } from "@skillhill/contracts";

export class UsersService {
  /**
   * Helper to locate user by case-insensitive username or ObjectId string.
   * Supports 'me' when currentUserId is provided, and provides an idempotent repair
   * path for legitimate accounts that may be missing a persistent username.
   */
  private async findUser(usernameOrId: string, currentUserId?: string): Promise<IUser & { _id: Types.ObjectId }> {
    if (!usernameOrId || typeof usernameOrId !== "string") {
      throw new BadRequestError("Valid username or user ID is required");
    }

    // Resolve 'me' identifier for authenticated sessions
    if (usernameOrId === "me") {
      if (!currentUserId) {
        throw new BadRequestError("Authentication required to access profile");
      }
      usernameOrId = currentUserId;
    }

    let user: any = null;
    if (Types.ObjectId.isValid(usernameOrId)) {
      user = await User.findById(usernameOrId).lean();
      // Safe idempotent repair: ensure legitimate account found by ID has a persistent username
      if (user && !user.username) {
        const candidateBase =
          (user.firstName && user.lastName ? `${user.firstName}_${user.lastName}` : user.firstName) ||
          user.email.split("@")[0] ||
          "player";
        const provisionedUsername = await generateUniqueUsername(candidateBase);
        await User.findByIdAndUpdate(user._id, { $set: { username: provisionedUsername } });
        user.username = provisionedUsername;
      }
    }

    if (!user) {
      // Escape special regex characters in username
      const escaped = usernameOrId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      user = await User.findOne({ username: new RegExp(`^${escaped}$`, "i") }).lean();
    }

    // Fallback repair check: if not found by username, check if an existing account
    // exists without a username where the synthetic name or email prefix matches
    if (!user) {
      const parts = usernameOrId.split("_");
      const firstNamePart = parts[0];
      const lastNamePart = parts.slice(1).join(" ");
      const escapedFirst = firstNamePart.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const escapedEmail = usernameOrId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

      const queryCandidates: any[] = [{ email: new RegExp(`^${escapedEmail}@`, "i") }];
      if (lastNamePart) {
        const escapedLast = lastNamePart.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        queryCandidates.push({
          firstName: new RegExp(`^${escapedFirst}$`, "i"),
          lastName: new RegExp(`^${escapedLast}$`, "i"),
        });
      } else {
        queryCandidates.push({
          firstName: new RegExp(`^${escapedFirst}$`, "i"),
        });
      }

      const legacyUser = await User.findOne({
        $and: [
          {
            $or: [
              { username: { $exists: false } },
              { username: null },
              { username: "" },
            ],
          },
          { $or: queryCandidates },
        ],
      });

      if (legacyUser) {
        const candidateBase = usernameOrId;
        const resolvedUsername = await generateUniqueUsername(candidateBase);
        legacyUser.username = resolvedUsername;
        await legacyUser.save();
        user = legacyUser.toObject();
      }
    }

    if (!user || (user as any).deletedAt || (user as any).accountStatus === "banned") {
      throw new NotFoundError("Player profile not found or account unavailable");
    }

    return user as unknown as IUser & { _id: Types.ObjectId };
  }

  /**
   * Get safe public profile metadata. Only exposes email to owner.
   */
  async getPublicProfile(usernameOrId: string, currentUserId?: string): Promise<PublicProfileDto> {
    const user = await this.findUser(usernameOrId, currentUserId);
    const isOwner = !!(currentUserId && currentUserId === user._id.toString());

    const username =
      user.username ||
      (user.firstName && user.lastName ? `${user.firstName}_${user.lastName}` : user.firstName) ||
      user.email.split("@")[0] ||
      "player";

    const displayName =
      user.firstName && user.lastName
        ? `${user.firstName} ${user.lastName}`
        : user.firstName || username;

    const competitiveRating = user.competitiveRating ?? 1200;
    const highestRating = user.highestRating ?? competitiveRating;
    const division = getDivisionFromRating(competitiveRating);
    const ratedContestCount = user.ratedContestCount ?? 0;

    return {
      userId: user._id.toString(),
      username,
      displayName,
      firstName: user.firstName,
      lastName: isOwner ? user.lastName : undefined,
      avatarUrl: getEffectiveAvatar(user) || "",
      customAvatarUrl: user.customAvatarUrl,
      bio: user.bio || "",
      createdAt: user.createdAt ? user.createdAt.toISOString() : new Date().toISOString(),
      competitiveRating,
      highestRating,
      division,
      ratedContestCount,
      isOwner,
      email: isOwner ? user.email : undefined,
    };
  }

  /**
   * Get problem solving statistics for any player.
   */
  async getUserStats(usernameOrId: string, currentUserId?: string): Promise<UserStatsDto> {
    const user = await this.findUser(usernameOrId, currentUserId);
    const userId = user._id;

    // Submissions query: only count official practice and contest submissions (exclude virtual)
    const totalSubmissions = await Submission.countDocuments({
      userId,
      isVirtual: { $ne: true },
    });

    const acceptedSubmissions = await Submission.countDocuments({
      userId,
      verdict: "accepted",
      isVirtual: { $ne: true },
    });

    // Distinct accepted problem IDs
    const solvedProblemIds = await Submission.distinct("problemId", {
      userId,
      verdict: "accepted",
      isVirtual: { $ne: true },
    });

    const solvedCount = solvedProblemIds.length;
    const difficultyBreakdown = { easy: 0, medium: 0, hard: 0 };

    if (solvedProblemIds.length > 0) {
      const solvedProblems = await Problem.find({
        _id: { $in: solvedProblemIds },
        isPublished: true,
      })
        .select("difficulty")
        .lean()
        .exec();

      for (const p of solvedProblems) {
        if (p.difficulty === "easy") difficultyBreakdown.easy++;
        else if (p.difficulty === "medium") difficultyBreakdown.medium++;
        else if (p.difficulty === "hard") difficultyBreakdown.hard++;
      }
    }

    const acceptanceRate =
      totalSubmissions > 0
        ? Math.round((acceptedSubmissions / totalSubmissions) * 1000) / 10
        : 0;

    return {
      totalSubmissions,
      acceptedSubmissions,
      solvedCount,
      acceptanceRate,
      difficultyBreakdown,
    };
  }

  /**
   * Get paginated solved problems list with difficulty / search filters.
   */
  async getUserSolvedProblems(
    usernameOrId: string,
    query: SolvedProblemsQuery,
    currentUserId?: string
  ): Promise<SolvedProblemsResponseDto> {
    const user = await this.findUser(usernameOrId, currentUserId);
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(50, Math.max(1, query.limit || 20));
    const skip = (page - 1) * limit;

    const matchStage: any = {
      userId: user._id,
      verdict: "accepted",
      isVirtual: { $ne: true },
    };

    const problemFilter: any = {
      "problem.isPublished": true,
    };

    if (query.difficulty && query.difficulty !== "all") {
      problemFilter["problem.difficulty"] = query.difficulty;
    }

    if (query.search && query.search.trim()) {
      const escaped = query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      problemFilter["problem.title"] = new RegExp(escaped, "i");
    }

    const pipeline: any[] = [
      { $match: matchStage },
      { $sort: { createdAt: 1 } },
      {
        $group: {
          _id: "$problemId",
          firstSolvedAt: { $first: "$createdAt" },
        },
      },
      {
        $lookup: {
          from: "problems",
          localField: "_id",
          foreignField: "_id",
          as: "problem",
        },
      },
      { $unwind: "$problem" },
      { $match: problemFilter },
      { $sort: { firstSolvedAt: -1 } },
      {
        $facet: {
          total: [{ $count: "count" }],
          paginated: [{ $skip: skip }, { $limit: limit }],
        },
      },
    ];

    const [result] = await Submission.aggregate(pipeline);
    const total = result?.total?.[0]?.count || 0;
    const paginated = result?.paginated || [];

    const problems = paginated.map((item: any) => ({
      problemId: item._id.toString(),
      title: item.problem.title,
      slug: item.problem.slug,
      difficulty: item.problem.difficulty,
      tags: item.problem.tags || [],
      firstSolvedAt: item.firstSolvedAt.toISOString(),
    }));

    return {
      problems,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    };
  }

  /**
   * Get user contest participation (Ongoing, Upcoming, Recent, and private Virtual sessions for owner).
   */
  async getUserContests(usernameOrId: string, currentUserId?: string): Promise<UserContestsResponseDto> {
    const user = await this.findUser(usernameOrId, currentUserId);
    const isOwner = !!(currentUserId && currentUserId === user._id.toString());
    const now = new Date();

    // 1. Ongoing Contests (status: live where user is registered)
    const ongoingContests = await Contest.find({
      status: "live",
      registeredUserIds: user._id,
    })
      .sort({ startTime: -1 })
      .lean();

    // 2. Upcoming Contests (registered first, plus general upcoming)
    const upcomingContests = await Contest.find({
      status: "upcoming",
      startTime: { $gt: now },
    })
      .sort({ startTime: 1 })
      .limit(10)
      .lean();

    // 3. Recent Rated Official Contests from RatingEvent records
    const ratingEvents = await RatingEvent.find({ userId: user._id })
      .sort({ calculatedAt: -1 })
      .limit(15)
      .lean();

    const ongoing = ongoingContests.map((c: any) => ({
      id: c._id.toString(),
      title: c.title,
      slug: c.slug,
      status: "live" as const,
      startTime: c.startTime.toISOString(),
      endTime: c.endTime.toISOString(),
      durationMinutes: c.durationMinutes,
      isRegistered: true,
    }));

    const upcoming = upcomingContests.map((c: any) => ({
      id: c._id.toString(),
      title: c.title,
      slug: c.slug,
      status: "upcoming" as const,
      startTime: c.startTime.toISOString(),
      endTime: c.endTime.toISOString(),
      durationMinutes: c.durationMinutes,
      isRegistered: (c.registeredUserIds || []).some((uid: any) => uid.toString() === user._id.toString()),
    }));

    const recent = ratingEvents.map((e: any) => ({
      id: e.contestId.toString(),
      title: e.contestTitle,
      slug: e.contestSlug || "",
      status: "ended" as const,
      startTime: e.calculatedAt.toISOString(),
      endTime: e.calculatedAt.toISOString(),
      durationMinutes: 0,
      isRegistered: true,
      userRank: e.rank,
      userScore: e.newRating,
      penaltyTimeMs: 0,
      isVirtual: false,
    }));

    // 4. Virtual sessions (strictly private to owner)
    let virtualSessions = undefined;
    if (isOwner) {
      const sessions = await VirtualContestSession.find({ userId: user._id })
        .populate("contestId", "title slug")
        .sort({ createdAt: -1 })
        .limit(10)
        .lean();

      virtualSessions = sessions.map((s: any) => ({
        sessionId: s._id.toString(),
        contestId: s.contestId?._id ? s.contestId._id.toString() : s.contestId.toString(),
        contestTitle: s.contestId?.title || "Virtual Contest",
        status: s.status,
        startTime: (s.startTime || s.sessionStartTime || new Date()).toISOString(),
        endTime: (s.endTime || s.sessionEndTime || new Date()).toISOString(),
        score: s.score || 0,
        problemsSolved: s.solvedProblemIds?.length || s.problemsSolved || 0,
      }));
    }


    return {
      ongoing,
      upcoming,
      recent,
      virtualSessions,
    };
  }

  /**
   * Compute verified achievements from authoritative persisted database records.
   */
  async getUserAchievements(usernameOrId: string, currentUserId?: string): Promise<AchievementBadgeDto[]> {
    const user = await this.findUser(usernameOrId, currentUserId);
    const userId = user._id;

    const [
      solvedProblemIds,
      ratedContestsCount,
      typingFastAttempt,
      studyEnrollments,
    ] = await Promise.all([
      Submission.distinct("problemId", { userId, verdict: "accepted", isVirtual: { $ne: true } }),
      RatingEvent.countDocuments({ userId }),
      TypingAttempt.findOne({ userId, netWpm: { $gte: 60 }, accuracy: { $gte: 95 } }).lean(),
      StudyPlanEnrollment.find({ userId }).lean(),
    ]);

    const solvedCount = solvedProblemIds.length;
    const highestRating = user.highestRating ?? (user.competitiveRating ?? 1200);
    const maxStreak = Math.max(0, ...studyEnrollments.map((e: any) => e.streak || 0));
    const completedPlanCount = studyEnrollments.filter((e: any) => e.status === "completed").length;

    const badges: AchievementBadgeDto[] = [
      {
        id: "first_ac",
        title: "First Accepted",
        description: "Submit your very first Accepted solution on Skill Hill.",
        category: "solving",
        icon: "CheckCircle2",
        isUnlocked: solvedCount >= 1,
        progressText: `${Math.min(solvedCount, 1)} / 1`,
      },
      {
        id: "algo_specialist",
        title: "Algorithm Specialist",
        description: "Solve 5 distinct algorithmic problems.",
        category: "solving",
        icon: "Code2",
        isUnlocked: solvedCount >= 5,
        progressText: `${solvedCount} / 5 solved`,
      },
      {
        id: "century_solver",
        title: "Century Solver",
        description: "Solve 10 distinct algorithmic problems across difficulty tiers.",
        category: "solving",
        icon: "Trophy",
        isUnlocked: solvedCount >= 10,
        progressText: `${solvedCount} / 10 solved`,
      },
      {
        id: "contest_debutant",
        title: "Contest Debutant",
        description: "Compete in your first official rated tournament.",
        category: "contests",
        icon: "Medal",
        isUnlocked: ratedContestsCount >= 1,
        progressText: `${ratedContestsCount} / 1 rated contest`,
      },
      {
        id: "contest_veteran",
        title: "Contest Veteran",
        description: "Successfully compete in 5 or more official rated tournaments.",
        category: "contests",
        icon: "Shield",
        isUnlocked: ratedContestsCount >= 5,
        progressText: `${ratedContestsCount} / 5 rated contests`,
      },
      {
        id: "advanced_tier",
        title: "Advanced Division",
        description: "Achieve a competitive rating of 1500 or higher in tournament play.",
        category: "rating",
        icon: "Award",
        isUnlocked: highestRating >= 1500,
        progressText: `Peak: ${highestRating} / 1500`,
      },
      {
        id: "elite_division",
        title: "Elite Master",
        description: "Reach the prestigious Elite Division with a 2100+ competitive rating.",
        category: "rating",
        icon: "Flame",
        isUnlocked: highestRating >= 2100,
        progressText: `Peak: ${highestRating} / 2100`,
      },
      {
        id: "speed_demon",
        title: "Speed Benchmark",
        description: "Achieve 60+ Net WPM with at least 95% accuracy on the typing speed test.",
        category: "typing",
        icon: "Zap",
        isUnlocked: !!typingFastAttempt,
        progressText: typingFastAttempt
          ? `${(typingFastAttempt as any).netWpm} WPM (${(typingFastAttempt as any).accuracy}%)`
          : "Locked",
      },
      {
        id: "pathfinder",
        title: "Curriculum Scholar",
        description: "Enroll in and begin a structured Skill Hill Study Plan.",
        category: "learning",
        icon: "BookOpen",
        isUnlocked: studyEnrollments.length > 0,
        progressText: `${studyEnrollments.length} enrolled`,
      },
      {
        id: "mastery_scholar",
        title: "Plan Mastery",
        description: "Complete 100% of curriculum problems in a Study Plan.",
        category: "learning",
        icon: "GraduationCap",
        isUnlocked: completedPlanCount > 0,
        progressText: `${completedPlanCount} completed`,
      },
      {
        id: "daily_streak",
        title: "Streak Keeper",
        description: "Maintain a study and problem-solving streak for 3 or more consecutive days.",
        category: "learning",
        icon: "Flame",
        isUnlocked: maxStreak >= 3,
        progressText: `${maxStreak} / 3 days`,
      },
    ];

    return badges;
  }

  /**
   * Upload and set a custom profile picture for the authenticated user.
   * Validates file contents (magic bytes), resizes/normalizes to 400x400 WebP via sharp,
   * stores using the active storage adapter, cleans up previous custom avatar, and returns
   * the sanitized user profile DTO with custom avatar taking precedence.
   */
  async uploadAvatar(userId: string, fileBuffer: Buffer, originalFilename: string): Promise<UserProfileDto> {
    if (!fileBuffer || fileBuffer.length === 0) {
      throw new BadRequestError("No image file provided for avatar upload");
    }

    const detectedType = detectImageType(fileBuffer);
    if (!detectedType) {
      throw new BadRequestError(
        "Invalid or unsupported image file. Allowed formats: JPEG, PNG, WebP."
      );
    }

    const user = await User.findById(userId).exec();
    if (!user || user.deletedAt) {
      throw new NotFoundError("User not found");
    }

    const env = getEnv();
    if (env.NODE_ENV === "production" && !isCustomAvatarStorageActive()) {
      throw new BadRequestError(
        "Custom avatar upload is disabled: Persistent cloud storage (Cloudinary) is not configured in this production environment. Please configure CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET."
      );
    }

    let normalizedBuffer: Buffer;
    try {
      normalizedBuffer = await sharp(fileBuffer)
        .resize(400, 400, { fit: "cover", position: "center" })
        .webp({ quality: 85 })
        .toBuffer();
    } catch {
      throw new BadRequestError("Failed to process and normalize uploaded image");
    }

    const storageAdapter = getAvatarStorageAdapter();
    const uploadResult = await storageAdapter.upload(
      normalizedBuffer,
      "image/webp",
      originalFilename.replace(/\.[^/.]+$/, ".webp")
    );

    // If user previously had a custom avatar stored, check if safe to delete
    const oldKey = user.customAvatarKey;
    if (oldKey && oldKey !== uploadResult.key) {
      const isShared = await User.exists({
        _id: { $ne: user._id },
        customAvatarKey: oldKey,
      });
      if (!isShared) {
        await storageAdapter.delete(oldKey);
      }
    }

    user.customAvatarUrl = uploadResult.url;
    user.customAvatarKey = uploadResult.key;
    user.avatarUrl = uploadResult.url;
    await user.save();

    return toUserProfileDto(user as IUser & { _id: any });
  }

  /**
   * Removes custom avatar and reverts user to their provider photo or default initials.
   * Cleans up custom image file from storage if not referenced by another account.
   */
  async removeAvatar(userId: string): Promise<UserProfileDto> {
    const user = await User.findById(userId).exec();
    if (!user || user.deletedAt) {
      throw new NotFoundError("User not found");
    }

    const oldKey = user.customAvatarKey;
    if (oldKey) {
      const storageAdapter = getAvatarStorageAdapter();
      const isShared = await User.exists({
        _id: { $ne: user._id },
        customAvatarKey: oldKey,
      });
      if (!isShared) {
        await storageAdapter.delete(oldKey);
      }
    }

    user.customAvatarUrl = undefined;
    user.customAvatarKey = undefined;
    user.avatarUrl = getEffectiveAvatar(user);
    await user.save();

    return toUserProfileDto(user as IUser & { _id: any });
  }
}
