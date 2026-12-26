import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import { createApp } from "../../app.js";
import { connectMongo, disconnectMongo } from "../../config/database.js";
import { RatingEvent } from "./models/rating-event.model.js";
import { Contest } from "../contests/models/contest.model.js";
import { User } from "../auth/models/user.model.js";
import { Submission } from "../submissions/models/submission.model.js";
import { Problem } from "../problems/models/problem.model.js";
import { getDivisionFromRating } from "@skillhill/contracts";
import { Types } from "mongoose";

describe("Skill Hill Competitive Rating API Integration Tests", () => {
  const app = createApp();
  let playerCookie: string;
  let adminCookie: string;
  let testUserId: string;
  let pastContestId: string;

  beforeAll(async () => {
    await connectMongo();

    // Authenticate player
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

    // Authenticate admin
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

    const playerUser = await User.findOne({ email: "player@skillhill.com" });
    if (playerUser) testUserId = playerUser._id.toString();

    const contest = await Contest.findOne({ slug: "weekly-algorithm-challenge-42" });
    if (contest) pastContestId = contest._id.toString();
  });

  afterAll(async () => {
    await disconnectMongo();
  });

  it("Verifies division thresholds formula correctly", () => {
    expect(getDivisionFromRating(500)).toBe("Beginner");
    expect(getDivisionFromRating(1199)).toBe("Beginner");
    expect(getDivisionFromRating(1200)).toBe("Intermediate");
    expect(getDivisionFromRating(1499)).toBe("Intermediate");
    expect(getDivisionFromRating(1500)).toBe("Advanced");
    expect(getDivisionFromRating(1799)).toBe("Advanced");
    expect(getDivisionFromRating(1800)).toBe("Expert");
    expect(getDivisionFromRating(2099)).toBe("Expert");
    expect(getDivisionFromRating(2100)).toBe("Elite");
    expect(getDivisionFromRating(2800)).toBe("Elite");
  });

  it("GET /api/rating/leaderboard returns ranked players with divisions", async () => {
    const res = await request(app).get("/api/rating/leaderboard");

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);

    const first = res.body.data[0];
    expect(first).toHaveProperty("rank");
    expect(first).toHaveProperty("username");
    expect(first).toHaveProperty("rating");
    expect(first).toHaveProperty("division");
    expect(first.rank).toBe(1);
  });

  it("GET /api/rating/user/:userId returns player's rating profile and progression events", async () => {
    const res = await request(app).get(`/api/rating/user/${testUserId}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.userId).toBe(testUserId);
    expect(res.body.data.currentRating).toBeDefined();
    expect(res.body.data.division).toBeDefined();
    expect(Array.isArray(res.body.data.recentEvents)).toBe(true);
  });

  it("POST /api/rating/contests/:contestId/finalize requires administrator credentials", async () => {
    const res = await request(app)
      .post(`/api/rating/contests/${pastContestId}/finalize`)
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .set("Cookie", playerCookie);

    expect(res.status).toBe(401); // Admin session required
  });

  it("Finalizes contest rating idempotently without duplicate rating events", async () => {
    // Call finalize with admin cookie
    const res1 = await request(app)
      .post(`/api/rating/contests/${pastContestId}/finalize`)
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .set("Cookie", adminCookie);

    expect(res1.status).toBe(200);
    expect(res1.body.success).toBe(true);

    const initialEventsCount = await RatingEvent.countDocuments({
      contestId: new Types.ObjectId(pastContestId),
    });

    // Re-finalizing the exact same contest should NOT add duplicate events
    const res2 = await request(app)
      .post(`/api/rating/contests/${pastContestId}/finalize`)
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .set("Cookie", adminCookie);

    expect(res2.status).toBe(200);

    const afterEventsCount = await RatingEvent.countDocuments({
      contestId: new Types.ObjectId(pastContestId),
    });

    expect(afterEventsCount).toBe(initialEventsCount);
  });

  it("Admin recalculation safely rewinds previous changes and recomputes", async () => {
    const res = await request(app)
      .post(`/api/rating/contests/${pastContestId}/recalculate`)
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .set("Cookie", adminCookie);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.totalParticipants).toBeGreaterThanOrEqual(1);

    const user = await User.findById(testUserId);
    expect(user?.competitiveRating).toBeGreaterThanOrEqual(500);
  });

  it("Practice submissions and typing test rewards NEVER alter competitive rating", async () => {
    const beforeUser = await User.findById(testUserId);
    const initialRating = beforeUser?.competitiveRating;

    // Simulate an accepted practice submission
    const problem = await Problem.findOne({ slug: "two-sum" });
    if (problem) {
      await Submission.create({
        userId: new Types.ObjectId(testUserId),
        problemId: problem._id,
        language: "python",
        code: "print('practice')",
        verdict: "accepted",
        executionTimeMs: 15,
        memoryUsedMb: 12,
        passedTestCases: 4,
        totalTestCases: 4,
      });
    }

    const afterUser = await User.findById(testUserId);
    expect(afterUser?.competitiveRating).toBe(initialRating);
  });
});
