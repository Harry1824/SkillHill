import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import { createApp } from "../../app.js";
import { connectMongo, disconnectMongo } from "../../config/database.js";
import { User } from "../auth/models/user.model.js";
import { TypingAttempt } from "./models/typing-attempt.model.js";
import bcrypt from "bcryptjs";

describe("Typing Test API — Persistence, Security & Stats Integration", () => {
  const app = createApp();
  let player1Cookie = "";
  let player1Id = "";
  let player2Cookie = "";
  let player2Id = "";

  beforeAll(async () => {
    await connectMongo();

    const hashedPassword = await bcrypt.hash("Password123!", 10);

    // Create Player 1
    const p1 = await User.create({
      firstName: "Typing",
      lastName: "One",
      username: `typing_p1_${Date.now()}`,
      email: `typing_p1_${Date.now()}@example.com`,
      password: hashedPassword,
      role: "user",
      accountStatus: "active",
      authProvider: "email",
      isEmailVerified: true,
    });
    player1Id = p1._id.toString();

    // Create Player 2
    const p2 = await User.create({
      firstName: "Typing",
      lastName: "Two",
      username: `typing_p2_${Date.now()}`,
      email: `typing_p2_${Date.now()}@example.com`,
      password: hashedPassword,
      role: "user",
      accountStatus: "active",
      authProvider: "email",
      isEmailVerified: true,
    });
    player2Id = p2._id.toString();

    // Login Player 1
    const p1Login = await request(app)
      .post("/api/auth/login")
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .send({ login: p1.email, password: "Password123!" });
    const p1Cookies = p1Login.headers["set-cookie"];
    if (Array.isArray(p1Cookies)) {
      player1Cookie = p1Cookies.map((c) => c.split(";")[0]).join("; ");
    }

    // Login Player 2
    const p2Login = await request(app)
      .post("/api/auth/login")
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .send({ login: p2.email, password: "Password123!" });
    const p2Cookies = p2Login.headers["set-cookie"];
    if (Array.isArray(p2Cookies)) {
      player2Cookie = p2Cookies.map((c) => c.split(";")[0]).join("; ");
    }
  });

  afterAll(async () => {
    await TypingAttempt.deleteMany({ userId: { $in: [player1Id, player2Id] } });
    await User.deleteMany({ _id: { $in: [player1Id, player2Id] } });
    await disconnectMongo();
  });

  it("strictly rejects unauthenticated attempts to save typing records", async () => {
    const res = await request(app)
      .post("/api/typing-test/attempts")
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .send({
        wpm: 80,
        grossWpm: 85,
        accuracy: 98,
        durationSeconds: 60,
        elapsedSeconds: 60,
        correctChars: 400,
        incorrectChars: 5,
        totalChars: 405,
        passageCategory: "general",
      });

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  it("persists a valid typing attempt for an authenticated player", async () => {
    const res = await request(app)
      .post("/api/typing-test/attempts")
      .set("Cookie", player1Cookie)
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .send({
        wpm: 75.5,
        grossWpm: 80.2,
        accuracy: 97.4,
        durationSeconds: 60,
        elapsedSeconds: 60,
        correctChars: 375,
        incorrectChars: 10,
        totalChars: 385,
        passageCategory: "programming",
        passageTitle: "Concurrency Patterns",
        completed: true,
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.wpm).toBe(75.5);
    expect(res.body.data.userId).toBe(player1Id);
    expect(res.body.data.passageTitle).toBe("Concurrency Patterns");
  });

  it("rejects invalid or impossible typing attempt data", async () => {
    // 1. Cheat WPM > 300
    const cheatRes = await request(app)
      .post("/api/typing-test/attempts")
      .set("Cookie", player1Cookie)
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .send({
        wpm: 450,
        grossWpm: 450,
        accuracy: 100,
        durationSeconds: 60,
        elapsedSeconds: 60,
        correctChars: 2000,
        incorrectChars: 0,
        totalChars: 2000,
        passageCategory: "general",
      });
    expect(cheatRes.status).toBe(400);

    // 2. Inconsistent character arithmetic (totalChars !== correct + incorrect)
    const badSumRes = await request(app)
      .post("/api/typing-test/attempts")
      .set("Cookie", player1Cookie)
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .send({
        wpm: 60,
        grossWpm: 60,
        accuracy: 100,
        durationSeconds: 60,
        elapsedSeconds: 60,
        correctChars: 300,
        incorrectChars: 0,
        totalChars: 500, // mismatch
        passageCategory: "general",
      });
    expect(badSumRes.status).toBe(400);
    expect(badSumRes.body.error.message).toContain("Inconsistent metrics");
  });

  it("enforces strict user isolation when querying typing history", async () => {
    // Save an attempt for Player 2
    await request(app)
      .post("/api/typing-test/attempts")
      .set("Cookie", player2Cookie)
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .send({
        wpm: 92,
        grossWpm: 95,
        accuracy: 99,
        durationSeconds: 30,
        elapsedSeconds: 30,
        correctChars: 230,
        incorrectChars: 2,
        totalChars: 232,
        passageCategory: "general",
        completed: true,
      });

    // Player 1 queries their history
    const p1HistoryRes = await request(app)
      .get("/api/typing-test/attempts/me")
      .set("Cookie", player1Cookie);

    expect(p1HistoryRes.status).toBe(200);
    expect(p1HistoryRes.body.data.length).toBe(1);
    expect(p1HistoryRes.body.data[0].userId).toBe(player1Id);
    expect(p1HistoryRes.body.data[0].wpm).toBe(75.5);

    // Ensure Player 2's attempt (92 WPM) is NOT visible to Player 1
    const p1HasP2Data = p1HistoryRes.body.data.some((a: any) => a.userId === player2Id);
    expect(p1HasP2Data).toBe(false);
  });

  it("calculates personal best and accurate user typing statistics", async () => {
    // Add a second attempt for Player 1 with higher WPM
    await request(app)
      .post("/api/typing-test/attempts")
      .set("Cookie", player1Cookie)
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .send({
        wpm: 105,
        grossWpm: 110,
        accuracy: 98,
        durationSeconds: 60,
        elapsedSeconds: 60,
        correctChars: 520,
        incorrectChars: 5,
        totalChars: 525,
        passageCategory: "literature",
        completed: true,
      });

    const statsRes = await request(app)
      .get("/api/typing-test/attempts/stats")
      .set("Cookie", player1Cookie);

    expect(statsRes.status).toBe(200);
    expect(statsRes.body.data.personalBestWpm).toBe(105);
    expect(statsRes.body.data.totalTestsCompleted).toBe(2);
    expect(statsRes.body.data.totalCharactersTyped).toBe(385 + 525);
    expect(statsRes.body.data.preferredDuration).toBe(60);
  });
});
