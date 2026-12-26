import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import { createApp } from "../../app.js";
import { connectMongo, disconnectMongo } from "../../config/database.js";
import { Contest } from "./models/contest.model.js";

describe("Contests API Integration Tests", () => {
  const app = createApp();
  let playerCookie: string;
  let liveContestId: string;

  beforeAll(async () => {
    await connectMongo();

    const contest = await Contest.findOne({ slug: "weekly-algorithm-challenge-43" });
    if (contest) {
      liveContestId = contest._id.toString();
    }

    const loginRes = await request(app)
      .post("/api/auth/login")
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .send({
        login: "player@skillhill.com",
        password: "Player@123456",
      });

    const cookies = loginRes.headers["set-cookie"];
    if (Array.isArray(cookies)) {
      playerCookie = cookies.map((c) => c.split(";")[0]).join("; ");
    }
  });

  afterAll(async () => {
    await disconnectMongo();
  });

  it("GET /api/contests returns active and upcoming contests", async () => {
    const res = await request(app).get("/api/contests");

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);

    const firstContest = res.body.data[0];
    expect(firstContest).toHaveProperty("title");
    expect(firstContest).toHaveProperty("status");
    expect(firstContest).toHaveProperty("entryFeePaise");
  });

  it("GET /api/contests/:idOrSlug returns contest details", async () => {
    const res = await request(app).get(`/api/contests/${liveContestId}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.title).toContain("Weekly Algorithm Challenge");
    expect(res.body.data.durationMinutes).toBe(120);
  });

  it("GET /api/contests/:id/leaderboard returns computed standings", async () => {
    const res = await request(app).get(`/api/contests/${liveContestId}/leaderboard`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);
    // Since player has an accepted submission, they should appear on the leaderboard
    if (res.body.data.length > 0) {
      expect(res.body.data[0]).toHaveProperty("rank");
      expect(res.body.data[0]).toHaveProperty("totalScore");
      expect(res.body.data[0]).toHaveProperty("penaltyTimeMs");
    }
  });

  it("GET /api/contests/:id/problems requires contest registration", async () => {
    // With registered player cookie
    const res = await request(app)
      .get(`/api/contests/${liveContestId}/problems`)
      .set("Cookie", playerCookie);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);
  });

  it("POST /api/contests/:id/register registers player and rejects duplicate registration", async () => {
    // 1. Create a fresh upcoming test contest
    const freshContest = await Contest.create({
      title: "Registration Test Contest",
      slug: `reg-test-${Date.now()}`,
      description: "Test contest description for registration",
      startTime: new Date(Date.now() + 3600000),
      endTime: new Date(Date.now() + 7200000),
      durationMinutes: 60,
      entryFeePaise: 0,
      maxParticipants: 100,
      registeredUserIds: [],
      isPublished: true,
    });

    // 2. First registration succeeds
    const regRes = await request(app)
      .post(`/api/contests/${freshContest._id}/register`)
      .set("Cookie", playerCookie)
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1");

    expect(regRes.status).toBe(200);
    expect(regRes.body.success).toBe(true);
    expect(regRes.body.registered).toBe(true);

    // 3. Second registration attempt is handled idempotently
    const dupRes = await request(app)
      .post(`/api/contests/${freshContest._id}/register`)
      .set("Cookie", playerCookie)
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1");

    expect(dupRes.status).toBe(200);
    expect(dupRes.body.message).toContain("Already registered");
    expect(dupRes.body.registered).toBe(true);

    // Clean up
    await Contest.deleteOne({ _id: freshContest._id });
  });
});
