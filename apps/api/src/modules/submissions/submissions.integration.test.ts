import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import { createApp } from "../../app.js";
import { connectMongo, disconnectMongo } from "../../config/database.js";
import { Problem } from "../problems/models/problem.model.js";
import { Contest } from "../contests/models/contest.model.js";
import { Submission } from "./models/submission.model.js";

describe("Submissions API Integration Tests", () => {
  const app = createApp();
  let playerCookie: string;
  let playerId: string;
  let twoSumProblemId: string;
  let liveContestId: string;

  beforeAll(async () => {
    await connectMongo();

    const problem = await Problem.findOne({ slug: "two-sum" });
    if (problem) {
      twoSumProblemId = problem._id.toString();
    }

    const contest = await Contest.findOne({ slug: "weekly-algorithm-challenge-43" });
    if (contest) {
      liveContestId = contest._id.toString();
    }

    // Authenticate player
    const loginRes = await request(app)
      .post("/api/auth/login")
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .send({
        login: "player@skillhill.com",
        password: "Player@123456",
      });

    playerId = loginRes.body.data.user.id;
    const cookies = loginRes.headers["set-cookie"];
    if (Array.isArray(cookies)) {
      playerCookie = cookies.map((c) => c.split(";")[0]).join("; ");
    }
  });

  afterAll(async () => {
    await disconnectMongo();
  });

  it("rejects unauthenticated code execution", async () => {
    const res = await request(app)
      .post("/api/submissions/run")
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .send({
        problemId: twoSumProblemId,
        language: "python",
        code: "print('hello')",
      });

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  it("authenticated player can run code against sample test cases", async () => {
    const res = await request(app)
      .post("/api/submissions/run")
      .set("Cookie", playerCookie)
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .send({
        problemId: twoSumProblemId,
        language: "python",
        code: `
import sys
lines = sys.stdin.read().strip().split('\\n')
if len(lines) >= 2:
    nums = [int(x) for x in lines[0].split()]
    target = int(lines[1])
    seen = {}
    for i, num in enumerate(nums):
        comp = target - num
        if comp in seen:
            print(f"{seen[comp]} {i}")
            break
        seen[num] = i
`,
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.verdict).toBe("accepted");
    expect(res.body.data.testCaseResults.length).toBeGreaterThanOrEqual(1);
    expect(res.body.data.testCaseResults[0].passed).toBe(true);
  });

  it("authenticated player submits solution and receives queued status immediately without blocking Express", async () => {
    const res = await request(app)
      .post("/api/submissions")
      .set("Cookie", playerCookie)
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .send({
        problemId: twoSumProblemId,
        language: "python",
        code: `
import sys
lines = sys.stdin.read().strip().split('\\n')
if len(lines) >= 2:
    nums = [int(x) for x in lines[0].split()]
    target = int(lines[1])
    seen = {}
    for i, num in enumerate(nums):
        comp = target - num
        if comp in seen:
            print(f"{seen[comp]} {i}")
            break
        seen[num] = i
`,
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.verdict).toBe("queued");
    expect(res.body.data.id).toBeDefined();

    const submissionId = res.body.data.id;

    // Simulate judge worker evaluation
    await Submission.findByIdAndUpdate(submissionId, {
      $set: {
        verdict: "accepted",
        passedTestCases: 3,
        totalTestCases: 3,
        executionTimeMs: 42,
        memoryUsedMb: 18,
        testCaseResults: [
          {
            testCaseIndex: 1,
            isSample: true,
            passed: true,
            actualOutput: "0 1",
            expectedOutput: "0 1",
            executionTimeMs: 12,
            memoryUsedMb: 14,
          },
          {
            testCaseIndex: 2,
            isSample: false,
            passed: true,
            actualOutput: "secret",
            expectedOutput: "secret",
            executionTimeMs: 15,
            memoryUsedMb: 16,
          },
          {
            testCaseIndex: 3,
            isSample: false,
            passed: true,
            actualOutput: "secret2",
            expectedOutput: "secret2",
            executionTimeMs: 15,
            memoryUsedMb: 18,
          },
        ],
      },
    });

    // Fetch submission through API to verify final persisted state and hidden test case masking
    const getRes = await request(app)
      .get(`/api/submissions/${submissionId}`)
      .set("Cookie", playerCookie);

    expect(getRes.status).toBe(200);
    expect(getRes.body.data.verdict).toBe("accepted");
    expect(getRes.body.data.passedTestCases).toBe(getRes.body.data.totalTestCases);

    // Verify hidden test case output privacy
    for (const tc of getRes.body.data.testCaseResults) {
      if (!tc.isSample) {
        expect(tc.actualOutput).toBeUndefined();
        expect(tc.expectedOutput).toBeUndefined();
        expect(tc.error).toBeUndefined();
      } else {
        expect(tc.actualOutput).toBeDefined();
        expect(tc.expectedOutput).toBeDefined();
      }
    }
  });

  it("handles wrong answer submission properly through judge pipeline", async () => {
    const res = await request(app)
      .post("/api/submissions")
      .set("Cookie", playerCookie)
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .send({
        problemId: twoSumProblemId,
        language: "python",
        code: `print("999 999")`,
      });

    expect(res.status).toBe(201);
    expect(res.body.data.verdict).toBe("queued");

    const submissionId = res.body.data.id;
    await Submission.findByIdAndUpdate(submissionId, {
      $set: {
        verdict: "wrong_answer",
        passedTestCases: 0,
        totalTestCases: 3,
        executionTimeMs: 30,
        memoryUsedMb: 15,
        testCaseResults: [
          {
            testCaseIndex: 1,
            isSample: true,
            passed: false,
            actualOutput: "999 999",
            expectedOutput: "0 1",
            executionTimeMs: 10,
            memoryUsedMb: 14,
          },
        ],
      },
    });

    const getRes = await request(app)
      .get(`/api/submissions/${submissionId}`)
      .set("Cookie", playerCookie);

    expect(getRes.status).toBe(200);
    expect(getRes.body.data.verdict).toBe("wrong_answer");
    expect(getRes.body.data.passedTestCases).toBe(0);
  });

  it("rejects submission with unsupported programming language with 400 Bad Request", async () => {
    const res = await request(app)
      .post("/api/submissions")
      .set("Cookie", playerCookie)
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .send({
        problemId: twoSumProblemId,
        language: "ruby", // not in allowed list
        code: `puts "hello"`,
      });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  it("enforces contest rules during submission", async () => {
    // 1. Invalid contest ID
    const fakeContestId = new mongoose.Types.ObjectId().toString();
    const invalidContestRes = await request(app)
      .post("/api/submissions")
      .set("Cookie", playerCookie)
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .send({
        problemId: twoSumProblemId,
        contestId: fakeContestId,
        language: "python",
        code: `print("0 1")`,
      });

    expect(invalidContestRes.status).toBe(404);

    // 2. Unregistered user in contest
    if (liveContestId) {
      // Create a new distinct player who has NOT registered for the contest
      const uniqueSuffix = Date.now();
      const unregisteredUserEmail = `unregistered_${uniqueSuffix}@test.com`;
      await request(app)
        .post("/api/auth/register")
        .set("Origin", "http://localhost:3000")
        .set("X-SkillHill-Client", "1")
        .send({
          firstName: "Unregistered",
          lastName: "User",
          username: `unregistered_${uniqueSuffix}`,
          email: unregisteredUserEmail,
          password: "Password123!",
        });

      const unregLogin = await request(app)
        .post("/api/auth/login")
        .set("Origin", "http://localhost:3000")
        .set("X-SkillHill-Client", "1")
        .send({
          login: unregisteredUserEmail,
          password: "Password123!",
        });

      const cookies = unregLogin.headers["set-cookie"];
      const unregCookie = Array.isArray(cookies) ? cookies.map((c) => c.split(";")[0]).join("; ") : "";

      const contestSubRes = await request(app)
        .post("/api/submissions")
        .set("Cookie", unregCookie)
        .set("Origin", "http://localhost:3000")
        .set("X-SkillHill-Client", "1")
        .send({
          problemId: twoSumProblemId,
          contestId: liveContestId,
          language: "python",
          code: `print("0 1")`,
        });

      expect(contestSubRes.status).toBe(403);
      expect(contestSubRes.body.error.message).toContain("registered");
    }
  });

  it("retrieves submission history for a problem", async () => {
    const res = await request(app)
      .get(`/api/submissions/problem/${twoSumProblemId}`)
      .set("Cookie", playerCookie);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
  });

  it("enforces access control preventing users from retrieving another user's private submissions", async () => {
    // 1. Submit solution as player 1
    const subRes = await request(app)
      .post("/api/submissions")
      .set("Cookie", playerCookie)
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .send({
        problemId: twoSumProblemId,
        language: "python",
        code: `print("0 1")`,
      });

    const submissionId = subRes.body.data.id;
    expect(submissionId).toBeDefined();

    // 2. Owner can retrieve it
    const ownerRes = await request(app)
      .get(`/api/submissions/${submissionId}`)
      .set("Cookie", playerCookie);
    expect(ownerRes.status).toBe(200);
    expect(ownerRes.body.data.id).toBe(submissionId);

    // 3. Register a second distinct player
    const secondUserEmail = `attacker_${Date.now()}@test.com`;
    const regRes = await request(app)
      .post("/api/auth/register")
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .send({
        firstName: "Second",
        lastName: "Player",
        username: `attacker_${Date.now()}`,
        email: secondUserEmail,
        password: "AttackerPassword123!",
      });
    expect(regRes.status).toBe(201);

    const login2Res = await request(app)
      .post("/api/auth/login")
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .send({
        login: secondUserEmail,
        password: "AttackerPassword123!",
      });

    let player2Cookie = "";
    const cookies2 = login2Res.headers["set-cookie"];
    if (Array.isArray(cookies2)) {
      player2Cookie = cookies2.map((c) => c.split(";")[0]).join("; ");
    }

    // 4. Second player attempting to access first player's submission is rejected with 403 Forbidden
    const forbiddenRes = await request(app)
      .get(`/api/submissions/${submissionId}`)
      .set("Cookie", player2Cookie);

    expect(forbiddenRes.status).toBe(403);
    expect(forbiddenRes.body.success).toBe(false);

    // 5. Unauthenticated request is rejected with 401
    const unauthRes = await request(app).get(`/api/submissions/${submissionId}`);
    expect(unauthRes.status).toBe(401);
  });

  it("calculates accurate player statistics and serves recent submission history", async () => {
    // 1. Get stats for player
    const statsRes = await request(app)
      .get("/api/submissions/user/stats")
      .set("Cookie", playerCookie);

    expect(statsRes.status).toBe(200);
    expect(statsRes.body.success).toBe(true);
    expect(statsRes.body.data).toHaveProperty("totalSubmissions");
    expect(statsRes.body.data).toHaveProperty("solvedCount");
    expect(statsRes.body.data).toHaveProperty("acceptanceRate");
    expect(statsRes.body.data).toHaveProperty("difficultyBreakdown");
    expect(typeof statsRes.body.data.totalSubmissions).toBe("number");
    expect(statsRes.body.data.totalSubmissions).toBeGreaterThan(0);

    // 2. Get recent submissions
    const recentRes = await request(app)
      .get("/api/submissions/user/recent")
      .set("Cookie", playerCookie);

    expect(recentRes.status).toBe(200);
    expect(recentRes.body.success).toBe(true);
    expect(Array.isArray(recentRes.body.data)).toBe(true);
    expect(recentRes.body.data.length).toBeGreaterThan(0);
    const firstSub = recentRes.body.data[0];
    expect(firstSub).toHaveProperty("problemTitle");
    expect(firstSub).toHaveProperty("verdict");
    expect(firstSub).toHaveProperty("language");
  });
});
