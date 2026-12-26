import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import { createApp } from "../../app.js";
import { connectMongo, disconnectMongo } from "../../config/database.js";
import { StudyPlan } from "./models/study-plan.model.js";
import { StudyPlanEnrollment } from "./models/study-plan-enrollment.model.js";
import { Problem } from "../problems/models/problem.model.js";
import { Submission } from "../submissions/models/submission.model.js";
import { User } from "../auth/models/user.model.js";
import { Types } from "mongoose";

describe("Study Plans API Integration Tests", () => {
  const app = createApp();
  let playerCookie: string;
  let adminCookie: string;
  let testPlanId: string;
  let testPlanSlug: string;
  let testProblemId: string;
  let testUserId: string;

  beforeAll(async () => {
    await connectMongo();

    // 1. Authenticate player
    const playerLogin = await request(app)
      .post("/api/auth/login")
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .send({
        login: "player@skillhill.com",
        password: "Player@123456",
      });

    const pCookies = playerLogin.headers["set-cookie"];
    if (Array.isArray(pCookies)) {
      playerCookie = pCookies.map((c) => c.split(";")[0]).join("; ");
    }

    const playerUser = await User.findOne({ email: "player@skillhill.com" });
    if (playerUser) {
      testUserId = playerUser._id.toString();
    }

    // 2. Authenticate admin
    const adminLogin = await request(app)
      .post("/api/admin/auth/login")
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .send({
        login: "admin@skillhill.com",
        password: "Admin@123456",
      });

    const aCookies = adminLogin.headers["set-cookie"];
    if (Array.isArray(aCookies)) {
      adminCookie = aCookies.map((c) => c.split(";")[0]).join("; ");
    }

    // 3. Locate or create a test problem and study plan
    let problem = await Problem.findOne({ slug: "sp-unique-test-problem" });
    if (!problem) {
      problem = await Problem.create({
        title: "SP Unique Test Problem",
        slug: "sp-unique-test-problem",
        description: "Test problem for study plans",
        difficulty: "easy",
        timeLimitMs: 1000,
        memoryLimitMb: 256,
        sampleTestCases: [{ input: "1", expectedOutput: "1" }],
        hiddenTestCases: [{ input: "1", expectedOutput: "1" }],
        starterTemplates: { python: "pass" },
        isPublished: true,
      });
    }
    testProblemId = problem._id.toString();

    let plan = await StudyPlan.findOne({ slug: "sp-integration-test-plan" });
    if (!plan) {
      plan = await StudyPlan.create({
        title: "DSA Foundations",
        slug: "sp-integration-test-plan",
        description: "Core algorithms and data structures.",
        difficulty: "beginner",
        estimatedDuration: "2 Weeks",
        topics: ["Arrays", "Hashing"],
        sections: [
          {
            title: "Arrays",
            description: "Array fundamentals",
            order: 0,
            problemIds: [new Types.ObjectId(testProblemId)],
          },
        ],
        dailyGoalCount: 1,
        isPublished: true,
        version: 1,
      });
    } else {
      plan.title = "DSA Foundations";
      plan.sections[0].problemIds = [new Types.ObjectId(testProblemId)];
      await plan.save();
    }

    testPlanId = plan._id.toString();
    testPlanSlug = plan.slug;

    // Clean up any existing enrollment and test submissions for clean test state
    if (testUserId) {
      await StudyPlanEnrollment.deleteMany({ userId: new Types.ObjectId(testUserId) });
      await Submission.deleteMany({
        userId: new Types.ObjectId(testUserId),
        problemId: new Types.ObjectId(testProblemId),
      });
    }
  });

  afterAll(async () => {
    await disconnectMongo();
  });

  it("GET /api/study-plans lists all published study plans", async () => {
    const res = await request(app).get("/api/study-plans");

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);

    const first = res.body.data.find((p: any) => p.slug === testPlanSlug);
    expect(first).toBeDefined();
    expect(first.title).toBe("DSA Foundations");
    expect(first.difficulty).toBe("beginner");
    expect(first.totalProblems).toBeGreaterThanOrEqual(1);
  });

  it("GET /api/study-plans/:slug returns plan details with ordered curriculum", async () => {
    const res = await request(app).get(`/api/study-plans/${testPlanSlug}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.slug).toBe(testPlanSlug);
    expect(res.body.data.sections).toBeInstanceOf(Array);
    expect(res.body.data.sections.length).toBeGreaterThanOrEqual(1);
    expect(res.body.data.sections[0]).toHaveProperty("problems");
  });

  it("POST /api/study-plans/:id/enroll requires player authentication", async () => {
    const res = await request(app)
      .post(`/api/study-plans/${testPlanId}/enroll`)
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1");

    expect(res.status).toBe(401);
  });

  it("POST /api/study-plans/:id/enroll enrolls authenticated player idempotently", async () => {
    const res1 = await request(app)
      .post(`/api/study-plans/${testPlanId}/enroll`)
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .set("Cookie", playerCookie);

    expect(res1.status).toBe(201);
    expect(res1.body.success).toBe(true);
    expect(res1.body.data.planId).toBe(testPlanId);
    expect(res1.body.data.status).toBe("active");
    expect(res1.body.data.progressPercent).toBeDefined();

    // Re-enrollment should return the existing record without duplicating
    const res2 = await request(app)
      .post(`/api/study-plans/${testPlanId}/enroll`)
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .set("Cookie", playerCookie);

    expect(res2.status).toBe(201);
    expect(res2.body.data.id).toBe(res1.body.data.id);
  });

  it("Derives progress authoritatively from accepted submissions", async () => {
    // Record an accepted submission for the test problem
    await Submission.findOneAndUpdate(
      {
        userId: new Types.ObjectId(testUserId),
        problemId: new Types.ObjectId(testProblemId),
      },
      {
        userId: new Types.ObjectId(testUserId),
        problemId: new Types.ObjectId(testProblemId),
        language: "python",
        code: "# Accepted",
        verdict: "accepted",
        executionTimeMs: 20,
        memoryUsedMb: 15,
        passedTestCases: 4,
        totalTestCases: 4,
      },
      { upsert: true, new: true }
    );

    // Fetch plan detail with player cookie
    const res = await request(app)
      .get(`/api/study-plans/${testPlanSlug}`)
      .set("Cookie", playerCookie);

    expect(res.status).toBe(200);
    expect(res.body.data.enrollment).toBeDefined();
    expect(res.body.data.enrollment.solvedProblemIds).toContain(testProblemId);
    expect(res.body.data.enrollment.progressPercent).toBeGreaterThan(0);
  });

  it("GET /api/study-plans/user/my returns player's enrolled plans", async () => {
    const res = await request(app)
      .get("/api/study-plans/user/my")
      .set("Cookie", playerCookie);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);
    const enrolled = res.body.data.find((e: any) => e.planId === testPlanId);
    expect(enrolled).toBeDefined();
    expect(enrolled.status).toBe("active");
  });

  it("POST /api/study-plans/:id/archive allows player to leave a plan", async () => {
    const res = await request(app)
      .post(`/api/study-plans/${testPlanId}/archive`)
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .set("Cookie", playerCookie);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);

    const myRes = await request(app)
      .get("/api/study-plans/user/my")
      .set("Cookie", playerCookie);

    const active = myRes.body.data.find((e: any) => e.planId === testPlanId);
    expect(active).toBeUndefined();
  });

  it("Admin endpoints: non-admin cannot create or update study plans", async () => {
    const res = await request(app)
      .post("/api/study-plans/admin")
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .set("Cookie", playerCookie)
      .send({
        title: "Malicious Plan",
        slug: "malicious-plan",
        description: "Should fail",
        difficulty: "beginner",
        sections: [],
      });

    expect([401, 403]).toContain(res.status);
  });

  it("Admin endpoints: authenticated admin can create and version study plans", async () => {
    const testSlug = `admin-test-${Date.now()}`;
    const createRes = await request(app)
      .post("/api/study-plans/admin")
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .set("Cookie", adminCookie)
      .send({
        title: "Admin Test Plan",
        slug: testSlug,
        description: "Created by automated integration test.",
        difficulty: "intermediate",
        estimatedDuration: "1 Week",
        topics: ["Testing"],
        sections: [
          {
            title: "Phase 1",
            description: "Initial section",
            order: 0,
            problemIds: [testProblemId],
          },
        ],
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.success).toBe(true);
    expect(createRes.body.data.version).toBe(1);

    const createdId = createRes.body.data._id;

    // Update with section changes should bump version
    const updateRes = await request(app)
      .put(`/api/study-plans/admin/${createdId}`)
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .set("Cookie", adminCookie)
      .send({
        sections: [
          {
            title: "Phase 1 Updated",
            description: "Modified section",
            order: 0,
            problemIds: [testProblemId],
          },
          {
            title: "Phase 2",
            description: "Second section",
            order: 1,
            problemIds: [],
          },
        ],
      });

    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.version).toBe(2);

    // Delete created plan
    const deleteRes = await request(app)
      .delete(`/api/study-plans/admin/${createdId}`)
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .set("Cookie", adminCookie);

    expect(deleteRes.status).toBe(200);
    expect(deleteRes.body.success).toBe(true);
  });
});
