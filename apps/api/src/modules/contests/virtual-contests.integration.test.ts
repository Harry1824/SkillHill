import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import { createApp } from "../../app.js";
import { connectMongo, disconnectMongo } from "../../config/database.js";
import { Contest } from "./models/contest.model.js";
import { VirtualContestSession } from "./models/virtual-contest-session.model.js";
import { Submission } from "../submissions/models/submission.model.js";
import { User } from "../auth/models/user.model.js";
import { Types } from "mongoose";

describe("Virtual Contests & Upsolving API Integration Tests", () => {
  const app = createApp();
  let playerCookie: string;
  let pastContestId: string;
  let liveContestId: string;
  let problemId: string;
  let activeSessionId: string;
  let testUserId: string;

  beforeAll(async () => {
    await connectMongo();

    // Authenticate test player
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

    const past = await Contest.findOne({ slug: "weekly-algorithm-challenge-42" });
    if (past) {
      pastContestId = past._id.toString();
      problemId = past.problemIds[0].toString();
    }

    const live = await Contest.findOne({ slug: "weekly-algorithm-challenge-43" });
    if (live) {
      liveContestId = live._id.toString();
    }

    // Clean up test player's virtual sessions for this contest
    if (testUserId && pastContestId) {
      await VirtualContestSession.deleteMany({
        userId: new Types.ObjectId(testUserId),
        contestId: new Types.ObjectId(pastContestId),
      });
    }
  });

  afterAll(async () => {
    await disconnectMongo();
  });

  it("GET /api/contests/virtual/eligible lists ended contests eligible for virtual participation", async () => {
    const res = await request(app).get("/api/contests/virtual/eligible");

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);

    const eligible = res.body.data.find((c: any) => c.id === pastContestId);
    expect(eligible).toBeDefined();
    expect(eligible.isEligibleForVirtual).toBe(true);

    // Live contest should NOT be in the virtual eligible list
    const liveContest = res.body.data.find((c: any) => c.id === liveContestId);
    expect(liveContest).toBeUndefined();
  });

  it("POST /api/contests/:id/virtual/start rejects live, ongoing contests", async () => {
    const res = await request(app)
      .post(`/api/contests/${liveContestId}/virtual/start`)
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .set("Cookie", playerCookie);

    expect(res.status).toBe(400);
    expect(res.body.error?.message || res.body.message).toContain("Virtual participation is only permitted for past completed contests");
  });

  it("POST /api/contests/:id/virtual/start starts a virtual session for past contest", async () => {
    const res = await request(app)
      .post(`/api/contests/${pastContestId}/virtual/start`)
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .set("Cookie", playerCookie);

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.contestId).toBe(pastContestId);
    expect(res.body.data.status).toBe("running");
    expect(res.body.data.remainingSeconds).toBeGreaterThan(0);

    activeSessionId = res.body.data.id;
  });

  it("Restores existing running session if player starts again or reconnects", async () => {
    const res = await request(app)
      .post(`/api/contests/${pastContestId}/virtual/start`)
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .set("Cookie", playerCookie);

    expect(res.status).toBe(201);
    expect(res.body.data.id).toBe(activeSessionId);
  });

  it("GET /api/contests/virtual/sessions/:sessionId returns session with authoritative timer", async () => {
    const res = await request(app)
      .get(`/api/contests/virtual/sessions/${activeSessionId}`)
      .set("Cookie", playerCookie);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.id).toBe(activeSessionId);
    expect(res.body.data.status).toBe("running");
    expect(res.body.data.remainingSeconds).toBeGreaterThan(0);
  });

  it("POST /api/contests/virtual/sessions/:sessionId/submit isolates virtual submissions", async () => {
    const res = await request(app)
      .post(`/api/contests/virtual/sessions/${activeSessionId}/submit`)
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .set("Cookie", playerCookie)
      .send({
        problemId,
        language: "python",
        code: "print('virtual answer')",
      });

    expect(res.status).toBe(202);
    expect(res.body.success).toBe(true);
    expect(res.body.data.submissionId).toBeDefined();

    // Verify submission record in DB has isVirtual: true and virtualSessionId set
    const sub = await Submission.findById(res.body.data.submissionId);
    expect(sub).toBeDefined();
    expect(sub!.isVirtual).toBe(true);
    expect(sub!.virtualSessionId?.toString()).toBe(activeSessionId);
    expect(sub!.contestId?.toString()).toBe(pastContestId);
  });

  it("Official contest leaderboard strictly excludes virtual submissions", async () => {
    // Mark the virtual submission as accepted
    const vSub = await Submission.findOne({ virtualSessionId: new Types.ObjectId(activeSessionId) });
    if (vSub) {
      vSub.verdict = "accepted";
      vSub.executionTimeMs = 5;
      await vSub.save();
    }

    // Retrieve official leaderboard for this contest
    const res = await request(app).get(`/api/contests/${pastContestId}/leaderboard`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);

    // Official leaderboard should NOT contain test player's virtual submission!
    const playerOfficialEntry = res.body.data.find(
      (entry: any) => entry.userId === testUserId && entry.isVirtual === true
    );
    expect(playerOfficialEntry).toBeUndefined();
  });

  it("GET /api/contests/virtual/sessions/:sessionId/standings returns isolated virtual standings", async () => {
    const res = await request(app)
      .get(`/api/contests/virtual/sessions/${activeSessionId}/standings`)
      .set("Cookie", playerCookie);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);

    const playerEntry = res.body.data.find((e: any) => e.userId === testUserId);
    expect(playerEntry).toBeDefined();
    expect(playerEntry.isVirtual).toBe(true);
  });

  it("GET /api/contests/:id/upsolving returns comprehensive problem status", async () => {
    const res = await request(app)
      .get(`/api/contests/${pastContestId}/upsolving`)
      .set("Cookie", playerCookie);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.contestId).toBe(pastContestId);
    expect(Array.isArray(res.body.data.problems)).toBe(true);
    expect(res.body.data.totalProblems).toBeGreaterThanOrEqual(1);

    const prob = res.body.data.problems[0];
    expect(prob).toHaveProperty("status");
    expect(prob).toHaveProperty("isReviewed");
  });

  it("POST /api/contests/:id/upsolving/review marks problem as reviewed", async () => {
    const res = await request(app)
      .post(`/api/contests/${pastContestId}/upsolving/review`)
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .set("Cookie", playerCookie)
      .send({ problemId });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);

    const upsolvingRes = await request(app)
      .get(`/api/contests/${pastContestId}/upsolving`)
      .set("Cookie", playerCookie);

    const prob = upsolvingRes.body.data.problems.find((p: any) => p.problemId === problemId);
    expect(prob).toBeDefined();
    expect(prob.isReviewed).toBe(true);
  });
});
