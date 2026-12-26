import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import { createApp } from "../../app.js";
import { connectMongo, disconnectMongo } from "../../config/database.js";
import { User } from "../auth/models/user.model.js";
import { Problem } from "../problems/models/problem.model.js";
import { Submission } from "../submissions/models/submission.model.js";

describe("Admin API Integration Tests", () => {
  const app = createApp();
  let adminCookie: string;
  let adminUserId: string;
  let playerCookie: string;
  let testUserId: string;
  let twoSumProblemId: string;

  beforeAll(async () => {
    await connectMongo();

    // Authenticate player
    const playerRes = await request(app)
      .post("/api/auth/login")
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .send({
        login: "player@skillhill.com",
        password: "Player@123456",
      });

    const playerCookies = playerRes.headers["set-cookie"];
    if (Array.isArray(playerCookies)) {
      playerCookie = playerCookies.map((c) => c.split(";")[0]).join("; ");
    }

    // Authenticate admin staff via /api/admin/auth/login
    const adminRes = await request(app)
      .post("/api/admin/auth/login")
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .send({
        login: "admin@skillhill.com",
        password: "Admin@123456",
      });

    const adminCookies = adminRes.headers["set-cookie"];
    if (Array.isArray(adminCookies)) {
      adminCookie = adminCookies.map((c) => c.split(";")[0]).join("; ");
    }
    adminUserId = adminRes.body.data.user.id;

    let playerUser = await User.findOne({ email: "player@skillhill.com" });
    if (!playerUser) {
      playerUser = await User.create({
        email: "player@skillhill.com",
        username: "player_test_admin",
        passwordHash: "$2b$10$abcdefghijklmnopqrstuv",
        role: "player",
      });
    }
    testUserId = playerUser._id.toString();

    let twoSum = await Problem.findOne({ slug: "two-sum" });
    if (!twoSum) {
      twoSum = await Problem.create({
        title: "Two Sum",
        slug: "two-sum",
        description: "Given an array of integers, return indices of the two numbers.",
        difficulty: "easy",
        tags: ["array", "hash-table"],
        inputFormat: "nums = [2,7,11,15], target = 9",
        outputFormat: "[0,1]",
        constraints: "2 <= nums.length <= 10^4",
        timeLimitMs: 1000,
        memoryLimitMb: 256,
        isPublished: true,
        testCases: [{ input: "2 7 11 15\n9", expectedOutput: "0 1", isSample: true }],
      });
    }
    twoSumProblemId = twoSum._id.toString();
  });

  afterAll(async () => {
    await disconnectMongo();
  });

  it("strictly rejects unauthenticated access to admin stats", async () => {
    const res = await request(app).get("/api/admin/stats");
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  it("strictly rejects player session tokens on admin routes (cookie isolation)", async () => {
    const res = await request(app)
      .get("/api/admin/stats")
      .set("Cookie", playerCookie);

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  it("authenticated admin successfully retrieves system stats with real activity", async () => {
    const res = await request(app)
      .get("/api/admin/stats")
      .set("Cookie", adminCookie);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toHaveProperty("userCount");
    expect(res.body.data).toHaveProperty("problemCount");
    expect(res.body.data).toHaveProperty("submissionCount");
    expect(res.body.data).toHaveProperty("acceptanceRate");
    expect(res.body.data).toHaveProperty("paymentsEnabled", false);
  });

  it("admin can perform problem management with hidden test cases", async () => {
    // 1. Create problem with both sample and private test cases
    const createRes = await request(app)
      .post("/api/admin/problems")
      .set("Cookie", adminCookie)
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .send({
        title: "Admin Test Problem Matrix",
        description: "Test description for admin creation",
        difficulty: "hard",
        tags: ["matrix", "dp"],
        timeLimitMs: 1500,
        memoryLimitMb: 128,
        testCases: [
          { input: "1 2", expectedOutput: "3", isSample: true },
          { input: "99 100", expectedOutput: "199", isSample: false }, // secret test case
        ],
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.success).toBe(true);
    const createdId = createRes.body.data._id;

    // 2. Retrieve problem as admin - private test cases must be present
    const getRes = await request(app)
      .get(`/api/admin/problems/${createdId}`)
      .set("Cookie", adminCookie);

    expect(getRes.status).toBe(200);
    expect(getRes.body.data.testCases.length).toBe(2);
    expect(getRes.body.data.testCases[1].expectedOutput).toBe("199");

    // 3. Delete problem
    const deleteRes = await request(app)
      .delete(`/api/admin/problems/${createdId}`)
      .set("Cookie", adminCookie)
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1");

    expect(deleteRes.status).toBe(200);
    expect(deleteRes.body.success).toBe(true);
  });

  it("admin can manage contests (Create, Update, Delete)", async () => {
    const createRes = await request(app)
      .post("/api/admin/contests")
      .set("Cookie", adminCookie)
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .send({
        title: "Admin Sprint Championship",
        description: "Championship for top coders",
        startTime: new Date(Date.now() + 3600000).toISOString(),
        endTime: new Date(Date.now() + 7200000).toISOString(),
        durationMinutes: 60,
        problemIds: twoSumProblemId ? [twoSumProblemId] : [],
      });

    expect(createRes.status).toBe(201);
    const contestId = createRes.body.data._id;

    // Update contest
    const updateRes = await request(app)
      .put(`/api/admin/contests/${contestId}`)
      .set("Cookie", adminCookie)
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .send({
        description: "Updated championship rules",
      });

    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.description).toBe("Updated championship rules");

    // Delete contest
    const deleteRes = await request(app)
      .delete(`/api/admin/contests/${contestId}`)
      .set("Cookie", adminCookie)
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1");

    expect(deleteRes.status).toBe(200);
  });

  it("admin can monitor submissions and trigger rejudge", async () => {
    // Create a dummy submission
    const sub = await Submission.create({
      userId: testUserId,
      problemId: twoSumProblemId,
      language: "python",
      code: "print('0 1')",
      verdict: "wrong_answer",
      executionTimeMs: 40,
      memoryUsedMb: 12,
      passedTestCases: 0,
      totalTestCases: 2,
    });

    // 1. List submissions
    const listRes = await request(app)
      .get("/api/admin/submissions")
      .set("Cookie", adminCookie);

    expect(listRes.status).toBe(200);
    expect(Array.isArray(listRes.body.data)).toBe(true);

    // 2. Get submission details
    const detailsRes = await request(app)
      .get(`/api/admin/submissions/${sub._id}`)
      .set("Cookie", adminCookie);

    expect(detailsRes.status).toBe(200);
    expect(detailsRes.body.data.code).toBe("print('0 1')");

    // 3. Trigger rejudge
    const rejudgeRes = await request(app)
      .post(`/api/admin/submissions/${sub._id}/rejudge`)
      .set("Cookie", adminCookie)
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1");

    expect(rejudgeRes.status).toBe(200);
    expect(rejudgeRes.body.data.verdict).toBe("queued");

    // Cleanup
    await Submission.findByIdAndDelete(sub._id);
  });

  it("admin can moderate user accounts and self-protection prevents self-banning or self-demotion", async () => {
    // 1. Moderate player account status
    const res = await request(app)
      .patch(`/api/admin/users/${testUserId}/status`)
      .set("Cookie", adminCookie)
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .send({ status: "flagged" });

    expect(res.status).toBe(200);
    expect(res.body.data.accountStatus).toBe("flagged");

    // Restore back to active
    await request(app)
      .patch(`/api/admin/users/${testUserId}/status`)
      .set("Cookie", adminCookie)
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .send({ status: "active" });

    // 2. Self-protection: Admin cannot ban their own account
    const selfBanRes = await request(app)
      .patch(`/api/admin/users/${adminUserId}/status`)
      .set("Cookie", adminCookie)
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .send({ status: "banned" });

    expect(selfBanRes.status).toBe(400);
    expect(selfBanRes.body.error.message).toContain("cannot ban their own");

    // 3. Self-protection: Admin cannot demote themselves to player
    const selfDemoteRes = await request(app)
      .patch(`/api/admin/users/${adminUserId}/role`)
      .set("Cookie", adminCookie)
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .send({ role: "player" });

    expect(selfDemoteRes.status).toBe(400);
    expect(selfDemoteRes.body.error.message).toContain("cannot revoke their own");
  });

  it("audit trail records administrative operations", async () => {
    const auditRes = await request(app)
      .get("/api/admin/audit")
      .set("Cookie", adminCookie);

    expect(auditRes.status).toBe(200);
    expect(Array.isArray(auditRes.body.data)).toBe(true);
    expect(auditRes.body.data.length).toBeGreaterThanOrEqual(1);
    expect(auditRes.body.data[0]).toHaveProperty("action");
    expect(auditRes.body.data[0]).toHaveProperty("adminEmail");
  });
});
