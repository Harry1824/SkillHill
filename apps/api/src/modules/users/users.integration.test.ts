import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import { createApp } from "../../app.js";
import { connectMongo, disconnectMongo } from "../../config/database.js";
import { User } from "../auth/models/user.model.js";
import { Problem } from "../problems/models/problem.model.js";
import { Submission } from "../submissions/models/submission.model.js";
import { Contest } from "../contests/models/contest.model.js";
import { RatingEvent } from "../rating/models/rating-event.model.js";
import { VirtualContestSession } from "../contests/models/virtual-contest-session.model.js";
import { Types } from "mongoose";

describe("Users & Player Profile API Integration Tests", () => {
  const app = createApp();
  let playerCookie: string;
  let otherPlayerCookie: string;
  let testUserId: string;
  let otherUserId: string;
  let testProblemId: string;
  let testContestId: string;

  beforeAll(async () => {
    await connectMongo();

    // 1. Authenticate primary test player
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
      playerUser.username = "player_test";
      playerUser.bio = "Algorithmic enthusiast building fast solutions.";
      await playerUser.save();
    }

    // 2. Authenticate second player (Other)
    let otherLogin = await request(app)
      .post("/api/auth/register")
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .send({
        firstName: "Other",
        lastName: "Player",
        username: "other_player_test",
        email: "other_test@skillhill.com",
        password: "Password@123456",
      });

    let oCookies = otherLogin.headers["set-cookie"];
    if (!oCookies) {
      otherLogin = await request(app)
        .post("/api/auth/login")
        .set("Origin", "http://localhost:3000")
        .set("X-SkillHill-Client", "1")
        .send({
          login: "other_test@skillhill.com",
          password: "Password@123456",
        });
      oCookies = otherLogin.headers["set-cookie"];
    }

    if (Array.isArray(oCookies)) {
      otherPlayerCookie = oCookies.map((c) => c.split(";")[0]).join("; ");
    }


    const otherUser = await User.findOne({ email: "alex@skillhill.com" });
    if (otherUser) {
      otherUserId = otherUser._id.toString();
    }

    // 3. Setup test problem & submission
    let prob = await Problem.findOne({ slug: "two-sum" });
    if (!prob) {
      prob = await Problem.create({
        title: "Two Sum",
        slug: "two-sum",
        description: "Find two numbers that add up to target.",
        difficulty: "easy",
        timeLimitMs: 1000,
        memoryLimitMb: 256,
        tags: ["Array", "Hash Table"],
        sampleTestCases: [{ input: "2 7 11 15\n9", expectedOutput: "0 1" }],
        hiddenTestCases: [{ input: "3 2 4\n6", expectedOutput: "1 2" }],
        starterTemplates: { python: "pass" },
        isPublished: true,
      });
    }
    testProblemId = prob._id.toString();

    // Clean and insert test submission
    await Submission.deleteMany({ userId: new Types.ObjectId(testUserId), problemId: prob._id });
    await Submission.create({
      userId: new Types.ObjectId(testUserId),
      problemId: prob._id,
      language: "python",
      code: "print('0 1')",
      verdict: "accepted",
      executionTimeMs: 25,
      memoryUsedMb: 12,
      passedTestCases: 2,
      totalTestCases: 2,
    });

    // 4. Setup test contest & virtual session
    let contest = await Contest.findOne({ slug: "profile-test-contest" });
    if (!contest) {
      contest = await Contest.create({
        title: "Profile Test Contest",
        slug: "profile-test-contest",
        description: "Contest for testing profile contest activity",
        rules: "Standard rules",
        startTime: new Date(Date.now() - 3600000),
        endTime: new Date(Date.now() - 1800000),
        durationMinutes: 60,
        problemIds: [prob._id],
        entryFeePaise: 0,
        prizePoolPaise: 0,
        status: "ended",
        registeredUserIds: [new Types.ObjectId(testUserId)],
      });
    }
    testContestId = contest._id.toString();

    // Clean & create a private virtual contest session for test player
    await VirtualContestSession.deleteMany({ userId: new Types.ObjectId(testUserId) });
    await VirtualContestSession.create({
      userId: new Types.ObjectId(testUserId),
      contestId: contest._id,
      startTime: new Date(Date.now() - 100000),
      endTime: new Date(Date.now() + 500000),
      durationMinutes: 60,
      status: "running",
      score: 100,
      penaltyMinutes: 30,
      solvedProblemIds: [prob._id],
    });
  });


  afterAll(async () => {
    await disconnectMongo();
  });

  it("GET /api/users/profile/:usernameOrId returns public profile with privacy filtering for guest", async () => {
    const res = await request(app).get(`/api/users/profile/player_test`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.username).toBe("player_test");
    expect(res.body.data.bio).toBe("Algorithmic enthusiast building fast solutions.");
    expect(res.body.data.competitiveRating).toBeDefined();
    expect(res.body.data.division).toBeDefined();
    expect(res.body.data.isOwner).toBe(false);
    expect(res.body.data.email).toBeUndefined(); // Email strictly redacted for guests
  });

  it("GET /api/users/profile/:usernameOrId includes email and isOwner: true for authenticated owner", async () => {
    const res = await request(app)
      .get(`/api/users/profile/player_test`)
      .set("Cookie", playerCookie);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.isOwner).toBe(true);
    expect(res.body.data.email).toBe("player@skillhill.com");
  });

  it("GET /api/users/profile/:usernameOrId returns 404 for nonexistent player", async () => {
    const res = await request(app).get(`/api/users/profile/nonexistent_user_9999`);

    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });

  it("GET /api/users/profile/:usernameOrId/stats returns authoritative problem-solving statistics", async () => {
    const res = await request(app).get(`/api/users/profile/player_test/stats`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.totalSubmissions).toBeGreaterThanOrEqual(1);
    expect(res.body.data.acceptedSubmissions).toBeGreaterThanOrEqual(1);
    expect(res.body.data.solvedCount).toBeGreaterThanOrEqual(1);
    expect(res.body.data.acceptanceRate).toBeGreaterThanOrEqual(0);
    expect(res.body.data.difficultyBreakdown).toBeDefined();
    expect(typeof res.body.data.difficultyBreakdown.easy).toBe("number");
  });

  it("GET /api/users/profile/:usernameOrId/solved-problems returns paginated solved problems", async () => {
    const res = await request(app).get(`/api/users/profile/player_test/solved-problems?page=1&limit=10`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.problems)).toBe(true);
    expect(res.body.total).toBeGreaterThanOrEqual(1);

    const firstProblem = res.body.problems[0];
    expect(firstProblem.title).toBeDefined();
    expect(firstProblem.slug).toBeDefined();
    expect(firstProblem.difficulty).toBeDefined();
    expect(firstProblem.firstSolvedAt).toBeDefined();
  });

  it("GET /api/users/profile/:usernameOrId/contests isolates private virtual sessions from other users", async () => {
    // 1. Another player views test user's contests
    const otherViewRes = await request(app)
      .get(`/api/users/profile/player_test/contests`)
      .set("Cookie", otherPlayerCookie);

    expect(otherViewRes.status).toBe(200);
    expect(otherViewRes.body.data.virtualSessions).toBeUndefined(); // Strictly omitted

    // 2. Profile owner views own contests
    const ownerViewRes = await request(app)
      .get(`/api/users/profile/player_test/contests`)
      .set("Cookie", playerCookie);

    expect(ownerViewRes.status).toBe(200);
    expect(Array.isArray(ownerViewRes.body.data.virtualSessions)).toBe(true);
    expect(ownerViewRes.body.data.virtualSessions.length).toBeGreaterThanOrEqual(1);
  });

  it("GET /api/users/profile/:usernameOrId/achievements returns verified achievement badges", async () => {
    const res = await request(app).get(`/api/users/profile/player_test/achievements`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThanOrEqual(8);

    const firstAc = res.body.data.find((b: any) => b.id === "first_ac");
    expect(firstAc).toBeDefined();
    expect(firstAc.isUnlocked).toBe(true); // Player has an accepted submission
  });

  it("PUT /api/users/profile updates profile and bio for authenticated player", async () => {
    const res = await request(app)
      .put("/api/users/profile")
      .set("Cookie", playerCookie)
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .send({
        firstName: "PlayerOne",
        lastName: "Pro",
        bio: "Updated competitive coding bio with performance focus.",
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.firstName).toBe("PlayerOne");
    expect(res.body.data.bio).toBe("Updated competitive coding bio with performance focus.");
  });

  it("GET /api/users/profile/:usernameOrId succeeds using authenticated user's actual MongoDB ObjectId", async () => {
    const res = await request(app)
      .get(`/api/users/profile/${testUserId}`)
      .set("Cookie", playerCookie);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.userId).toBe(testUserId);
    expect(res.body.data.username).toBe("player_test");
    expect(res.body.data.isOwner).toBe(true);
  });

  it("GET /api/users/profile/me resolves authenticated caller profile", async () => {
    const res = await request(app)
      .get("/api/users/profile/me")
      .set("Cookie", playerCookie);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.userId).toBe(testUserId);
    expect(res.body.data.isOwner).toBe(true);
  });

  it("safely recovers and provisions username for a legacy account missing username", async () => {
    const uniqueSuffix = `${Date.now()}_${Math.random().toString(36).substring(7)}`;
    const legacyUser = await User.create({
      firstName: "LegacyEinherjar",
      lastName: "User",
      email: `legacy_einherjar_${uniqueSuffix}@skillhill.com`,
      role: "user",
      accountStatus: "active",
      authProvider: "google",
      googleId: `legacy-google-id-${uniqueSuffix}`,
      isEmailVerified: true,
      // Note: username is intentionally undefined/omitted
    });

    // 1. Lookup by ObjectId triggers safe repair
    const idLookupRes = await request(app).get(`/api/users/profile/${legacyUser._id.toString()}`);
    expect(idLookupRes.status).toBe(200);
    expect(idLookupRes.body.success).toBe(true);
    expect(idLookupRes.body.data.username).toBeDefined();
    expect(idLookupRes.body.data.username).toContain("LegacyEinherjar");

    // Verify it was persisted to database
    const refreshed = await User.findById(legacyUser._id);
    expect(refreshed?.username).toBe(idLookupRes.body.data.username);

    // 2. Subsequent lookup by the provisioned username succeeds directly
    const usernameLookupRes = await request(app).get(`/api/users/profile/${refreshed!.username}`);
    expect(usernameLookupRes.status).toBe(200);
    expect(usernameLookupRes.body.data.userId).toBe(legacyUser._id.toString());
  });
});

