import { Types } from "mongoose";
import { StudyPlan, IStudyPlan } from "./models/study-plan.model.js";
import { StudyPlanEnrollment, IStudyPlanEnrollment } from "./models/study-plan-enrollment.model.js";
import { Problem } from "../problems/models/problem.model.js";
import { Submission } from "../submissions/models/submission.model.js";
import {
  CreateStudyPlanInput,
  UpdateStudyPlanInput,
  StudyPlanDto,
  StudyPlanSummaryDto,
  StudyPlanEnrollmentDto,
  StudyPlanDetailSection,
  StudyPlanProblemSummary,
} from "@skillhill/contracts";
import { NotFoundError, BadRequestError, ConflictError } from "../../middleware/error-handler.js";
import { logger } from "../../infrastructure/logger.js";

export class StudyPlansService {
  /**
   * Helper to format UTC YYYY-MM-DD date string.
   */
  private getUtcDateString(date = new Date()): string {
    return date.toISOString().split("T")[0];
  }

  /**
   * List all published study plans with optional user enrollment metadata.
   */
  async listPlans(
    userId?: string,
    query: { difficulty?: string; topic?: string; page?: number; limit?: number } = {}
  ): Promise<{ plans: StudyPlanSummaryDto[]; total: number; page: number; limit: number }> {
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(50, Math.max(1, query.limit || 20));
    const skip = (page - 1) * limit;

    const filter: Record<string, any> = { isPublished: true };
    if (query.difficulty) {
      filter.difficulty = query.difficulty;
    }
    if (query.topic) {
      filter.topics = query.topic;
    }

    const [plans, total] = await Promise.all([
      StudyPlan.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      StudyPlan.countDocuments(filter),
    ]);

    let userEnrollmentsMap = new Map<string, any>();
    let solvedProblemIdsSet = new Set<string>();

    if (userId) {
      const enrollments = await StudyPlanEnrollment.find({
        userId: new Types.ObjectId(userId),
        status: { $ne: "archived" },
      }).lean();

      for (const enr of enrollments) {
        userEnrollmentsMap.set(enr.planId.toString(), enr);
      }

      const acceptedSubmissions = await Submission.find({
        userId: new Types.ObjectId(userId),
        verdict: "accepted",
      }).distinct("problemId");

      for (const id of acceptedSubmissions) {
        solvedProblemIdsSet.add(id.toString());
      }
    }

    const summaries: StudyPlanSummaryDto[] = plans.map((p: any) => {
      const allProblemIds: string[] = [];
      for (const sec of p.sections || []) {
        for (const pid of sec.problemIds || []) {
          allProblemIds.push(pid.toString());
        }
      }
      const uniqueProblemIds = Array.from(new Set(allProblemIds));
      const totalProblems = uniqueProblemIds.length;

      const enrollment = userEnrollmentsMap.get(p._id.toString());
      let completedCount = 0;
      if (enrollment) {
        completedCount = uniqueProblemIds.filter((id) => solvedProblemIdsSet.has(id)).length;
      }

      const progressPercent = totalProblems > 0 ? Math.round((completedCount / totalProblems) * 100) : 0;

      return {
        id: p._id.toString(),
        slug: p.slug,
        title: p.title,
        description: p.description,
        difficulty: p.difficulty,
        estimatedDuration: p.estimatedDuration,
        topics: p.topics || [],
        totalProblems,
        isPublished: p.isPublished,
        version: p.version,
        isEnrolled: !!enrollment,
        progressPercent: enrollment ? progressPercent : undefined,
        completedProblems: enrollment ? completedCount : undefined,
      };
    });

    return { plans: summaries, total, page, limit };
  }

  /**
   * Get single study plan details and populated curriculum with authoritative solved status.
   */
  async getPlanBySlug(slug: string, userId?: string): Promise<StudyPlanDto> {
    const plan = (await StudyPlan.findOne({ slug, isPublished: true }).lean()) as (IStudyPlan & {
      _id: Types.ObjectId;
    }) | null;
    if (!plan) {
      throw new NotFoundError(`Study plan '${slug}' not found`);
    }

    // Collect all problem IDs in order
    const allProblemIds: Types.ObjectId[] = [];
    for (const sec of plan.sections || []) {
      for (const pid of sec.problemIds || []) {
        allProblemIds.push(new Types.ObjectId(pid));
      }
    }

    const problems = await Problem.find({
      _id: { $in: allProblemIds },
      isPublished: true,
    })
      .select("_id title slug difficulty tags")
      .lean();

    const problemMap = new Map<string, any>();
    for (const prob of problems) {
      problemMap.set((prob as any)._id.toString(), prob);
    }

    let solvedProblemIds = new Set<string>();
    let enrollmentDto: StudyPlanEnrollmentDto | null = null;

    if (userId) {
      const acceptedSubmissions = await Submission.find({
        userId: new Types.ObjectId(userId),
        problemId: { $in: allProblemIds },
        verdict: "accepted",
      }).distinct("problemId");

      for (const id of acceptedSubmissions) {
        solvedProblemIds.add(id.toString());
      }

      const enrollment = (await StudyPlanEnrollment.findOne({
        userId: new Types.ObjectId(userId),
        planId: plan._id,
      }).lean()) as any;

      if (enrollment && enrollment.status !== "archived") {
        const uniqueProblemIds = Array.from(new Set(allProblemIds.map((id) => id.toString())));
        const totalProblems = uniqueProblemIds.length;
        const solvedCount = uniqueProblemIds.filter((id) => solvedProblemIds.has(id)).length;
        const progressPercent = totalProblems > 0 ? Math.round((solvedCount / totalProblems) * 100) : 0;

        enrollmentDto = {
          id: enrollment._id.toString(),
          userId: enrollment.userId.toString(),
          planId: plan._id.toString(),
          planSlug: plan.slug,
          planTitle: plan.title,
          planVersion: enrollment.planVersion,
          status: enrollment.status,
          enrolledAt: enrollment.enrolledAt.toISOString(),
          completedAt: enrollment.completedAt?.toISOString(),
          lastActivityAt: enrollment.lastActivityAt.toISOString(),
          solvedProblemIds: Array.from(solvedProblemIds),
          totalProblems,
          progressPercent,
          dailyGoalStreak: enrollment.dailyGoalStreak || 0,
          lastGoalDate: enrollment.lastGoalDate,
        };
      }
    }

    const detailSections: StudyPlanDetailSection[] = (plan.sections || []).map((sec, idx) => {
      const secProblems: StudyPlanProblemSummary[] = (sec.problemIds || [])
        .map((pid: any) => {
          const prob = problemMap.get(pid.toString());
          if (!prob) return null;
          return {
            id: prob._id.toString(),
            title: prob.title,
            slug: prob.slug,
            difficulty: prob.difficulty,
            tags: prob.tags || [],
            isSolved: solvedProblemIds.has(prob._id.toString()),
          };
        })
        .filter(Boolean) as StudyPlanProblemSummary[];

      return {
        id: sec._id ? sec._id.toString() : `sec_${idx}`,
        title: sec.title,
        description: sec.description || "",
        order: sec.order ?? idx,
        problemIds: (sec.problemIds || []).map((id: any) => id.toString()),
        problems: secProblems,
      };
    });

    const uniqueProblemsCount = Array.from(new Set(allProblemIds.map((id) => id.toString()))).length;

    return {
      id: plan._id.toString(),
      slug: plan.slug,
      title: plan.title,
      description: plan.description,
      difficulty: plan.difficulty,
      estimatedDuration: plan.estimatedDuration,
      topics: plan.topics || [],
      sections: detailSections,
      totalProblems: uniqueProblemsCount,
      isPublished: plan.isPublished,
      version: plan.version,
      createdAt: plan.createdAt ? plan.createdAt.toISOString() : new Date().toISOString(),
      updatedAt: plan.updatedAt ? plan.updatedAt.toISOString() : new Date().toISOString(),
      enrollment: enrollmentDto,
    };
  }

  /**
   * Enroll authenticated player in a study plan. Idempotent: returns existing enrollment if active.
   */
  async enrollInPlan(userId: string, planId: string): Promise<StudyPlanEnrollmentDto> {
    const plan = (await StudyPlan.findById(planId).lean()) as (IStudyPlan & {
      _id: Types.ObjectId;
    }) | null;
    if (!plan || !plan.isPublished) {
      throw new NotFoundError("Study plan not found or currently unavailable");
    }

    let enrollment = await StudyPlanEnrollment.findOne({
      userId: new Types.ObjectId(userId),
      planId: plan._id,
    });

    if (enrollment) {
      if (enrollment.status === "archived") {
        enrollment.status = "active";
        enrollment.lastActivityAt = new Date();
        await enrollment.save();
      }
    } else {
      enrollment = await StudyPlanEnrollment.create({
        userId: new Types.ObjectId(userId),
        planId: plan._id,
        planVersion: plan.version,
        status: "active",
        enrolledAt: new Date(),
        lastActivityAt: new Date(),
        dailyGoalStreak: 0,
      });
    }

    // Calculate real progress from persisted submissions
    const allProblemIds: Types.ObjectId[] = [];
    for (const sec of plan.sections || []) {
      for (const pid of sec.problemIds || []) {
        allProblemIds.push(new Types.ObjectId(pid));
      }
    }
    const uniqueProblemIds = Array.from(new Set(allProblemIds.map((id) => id.toString())));
    const totalProblems = uniqueProblemIds.length;

    const acceptedProblemIds = await Submission.find({
      userId: new Types.ObjectId(userId),
      problemId: { $in: allProblemIds },
      verdict: "accepted",
    }).distinct("problemId");

    const solvedProblemIds = acceptedProblemIds.map((id) => id.toString());
    const progressPercent = totalProblems > 0 ? Math.round((solvedProblemIds.length / totalProblems) * 100) : 0;

    // If already solved all problems, mark completed
    if (progressPercent === 100 && enrollment.status !== "completed") {
      enrollment.status = "completed";
      enrollment.completedAt = new Date();
      await enrollment.save();
    }

    return {
      id: enrollment._id.toString(),
      userId: enrollment.userId.toString(),
      planId: plan._id.toString(),
      planSlug: plan.slug,
      planTitle: plan.title,
      planVersion: enrollment.planVersion,
      status: enrollment.status,
      enrolledAt: enrollment.enrolledAt.toISOString(),
      completedAt: enrollment.completedAt?.toISOString(),
      lastActivityAt: enrollment.lastActivityAt.toISOString(),
      solvedProblemIds,
      totalProblems,
      progressPercent,
      dailyGoalStreak: enrollment.dailyGoalStreak || 0,
      lastGoalDate: enrollment.lastGoalDate,
    };
  }

  /**
   * Get all active and completed enrollments for the authenticated player.
   */
  async getMyEnrollments(userId: string): Promise<StudyPlanEnrollmentDto[]> {
    const enrollments = await StudyPlanEnrollment.find({
      userId: new Types.ObjectId(userId),
      status: { $ne: "archived" },
    })
      .populate("planId")
      .sort({ lastActivityAt: -1 })
      .lean();

    const dtos: StudyPlanEnrollmentDto[] = [];

    for (const enr of enrollments) {
      const plan = enr.planId as unknown as IStudyPlan & { _id: Types.ObjectId };
      if (!plan) continue;

      const allProblemIds: string[] = [];
      for (const sec of plan.sections || []) {
        for (const pid of sec.problemIds || []) {
          allProblemIds.push(pid.toString());
        }
      }
      const uniqueProblemIds = Array.from(new Set(allProblemIds));
      const totalProblems = uniqueProblemIds.length;

      const accepted = await Submission.find({
        userId: new Types.ObjectId(userId),
        problemId: { $in: uniqueProblemIds.map((id) => new Types.ObjectId(id)) },
        verdict: "accepted",
      }).distinct("problemId");

      const solvedProblemIds = accepted.map((id) => id.toString());
      const progressPercent = totalProblems > 0 ? Math.round((solvedProblemIds.length / totalProblems) * 100) : 0;

      dtos.push({
        id: (enr as any)._id.toString(),
        userId: enr.userId.toString(),
        planId: plan._id.toString(),
        planSlug: plan.slug,
        planTitle: plan.title,
        planVersion: enr.planVersion,
        status: enr.status,
        enrolledAt: enr.enrolledAt.toISOString(),
        completedAt: enr.completedAt?.toISOString(),
        lastActivityAt: enr.lastActivityAt.toISOString(),
        solvedProblemIds,
        totalProblems,
        progressPercent,
        dailyGoalStreak: enr.dailyGoalStreak || 0,
        lastGoalDate: enr.lastGoalDate,
      });
    }

    return dtos;
  }

  /**
   * Archive / Leave an enrolled study plan.
   */
  async archiveEnrollment(userId: string, planId: string): Promise<{ success: boolean }> {
    const res = await StudyPlanEnrollment.findOneAndUpdate(
      { userId: new Types.ObjectId(userId), planId: new Types.ObjectId(planId) },
      { $set: { status: "archived" } },
      { new: true }
    );
    if (!res) {
      throw new NotFoundError("Enrollment record not found");
    }
    return { success: true };
  }

  /**
   * Update daily streak after a qualifying accepted submission.
   */
  async recordDailySubmissionActivity(userId: string): Promise<void> {
    const today = this.getUtcDateString();
    const yesterday = this.getUtcDateString(new Date(Date.now() - 86400000));

    const enrollments = await StudyPlanEnrollment.find({
      userId: new Types.ObjectId(userId),
      status: "active",
    });

    for (const enr of enrollments) {
      if (enr.lastGoalDate === today) {
        // Already recorded today
        continue;
      }

      if (enr.lastGoalDate === yesterday) {
        enr.dailyGoalStreak += 1;
      } else {
        enr.dailyGoalStreak = 1;
      }

      enr.lastGoalDate = today;
      enr.lastActivityAt = new Date();
      await enr.save();
    }
  }

  // ==========================================
  // ADMIN OPERATIONS
  // ==========================================

  async adminCreatePlan(input: CreateStudyPlanInput): Promise<IStudyPlan> {
    const existing = await StudyPlan.findOne({ slug: input.slug });
    if (existing) {
      throw new ConflictError(`Study plan with slug '${input.slug}' already exists`);
    }

    // Verify all problem IDs point to real problems
    const allProblemIds: string[] = [];
    for (const sec of input.sections || []) {
      for (const pid of sec.problemIds || []) {
        allProblemIds.push(pid);
      }
    }

    if (allProblemIds.length > 0) {
      const validProblems = await Problem.find({
        _id: { $in: allProblemIds.map((id) => new Types.ObjectId(id)) },
      }).distinct("_id");

      if (validProblems.length !== allProblemIds.length) {
        logger.warn(
          { total: allProblemIds.length, found: validProblems.length },
          "Some problem IDs in study plan sections do not exist"
        );
      }
    }

    const created = await StudyPlan.create({
      ...input,
      version: 1,
    });

    return created;
  }

  async adminUpdatePlan(id: string, input: UpdateStudyPlanInput): Promise<IStudyPlan> {
    const plan = await StudyPlan.findById(id);
    if (!plan) {
      throw new NotFoundError("Study plan not found");
    }

    if (input.slug && input.slug !== plan.slug) {
      const existing = await StudyPlan.findOne({ slug: input.slug, _id: { $ne: plan._id } });
      if (existing) {
        throw new ConflictError(`Slug '${input.slug}' is already taken`);
      }
    }

    // Bumps version if curriculum sections changed
    let shouldBumpVersion = false;
    if (input.sections && JSON.stringify(input.sections) !== JSON.stringify(plan.sections)) {
      shouldBumpVersion = true;
    }

    Object.assign(plan, input);
    if (shouldBumpVersion) {
      plan.version += 1;
    }

    await plan.save();
    return plan;
  }

  async adminDeletePlan(id: string): Promise<{ success: boolean }> {
    const plan = await StudyPlan.findById(id);
    if (!plan) {
      throw new NotFoundError("Study plan not found");
    }
    await StudyPlan.findByIdAndDelete(id);
    return { success: true };
  }

  /**
   * Find study plans that include a specific problem.
   */
  async getPlansForProblem(
    problemId: string,
    userId?: string
  ): Promise<Array<{ id: string; slug: string; title: string; difficulty: string; isEnrolled: boolean; isSolved: boolean }>> {
    if (!Types.ObjectId.isValid(problemId)) {
      return [];
    }

    const problemObjId = new Types.ObjectId(problemId);
    const plans = await StudyPlan.find({
      isPublished: true,
      "sections.problemIds": problemObjId,
    }).lean();

    let enrolledPlanIds = new Set<string>();
    let isProblemSolved = false;

    if (userId && Types.ObjectId.isValid(userId)) {
      const userObjId = new Types.ObjectId(userId);
      const enrollments = await StudyPlanEnrollment.find({
        userId: userObjId,
        status: { $ne: "archived" },
      }).lean();

      for (const enr of enrollments) {
        enrolledPlanIds.add(enr.planId.toString());
      }

      const solved = await Submission.exists({
        userId: userObjId,
        problemId: problemObjId,
        verdict: "accepted",
      });
      isProblemSolved = !!solved;
    }

    return plans.map((p: any) => ({
      id: p._id.toString(),
      slug: p.slug,
      title: p.title,
      difficulty: p.difficulty,
      isEnrolled: enrolledPlanIds.has(p._id.toString()),
      isSolved: isProblemSolved,
    }));
  }
}

