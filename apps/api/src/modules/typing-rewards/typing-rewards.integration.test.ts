import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { createApp } from "../../app.js";
import { connectMongo, disconnectMongo } from "../../config/database.js";
import { User } from "../auth/models/user.model.js";
import { RewardConfig } from "./models/reward-config.model.js";
import { TypingChallenge } from "./models/typing-challenge.model.js";
import { UserRewardBalance } from "./models/user-reward-balance.model.js";
import { RewardLedgerEntry } from "./models/reward-ledger-entry.model.js";
import { RedemptionRequest } from "./models/redemption-request.model.js";

describe("Typing Rewards API — Challenges, Point Ledger, Redemptions & Admin Controls", () => {
  const app = createApp();
  let playerCookie = "";
  let playerId = "";
  let playerEmail = "";
  let adminCookie = "";
  let adminId = "";

  beforeAll(async () => {
    await connectMongo();

    const hashedPassword = await bcrypt.hash("Password123!", 10);

    // Create Player
    playerEmail = `reward_player_${Date.now()}@example.com`;
    const player = await User.create({
      firstName: "Reward",
      lastName: "Player",
      username: `rplayer_${Date.now()}`,
      email: playerEmail,
      password: hashedPassword,
      role: "user",
      accountStatus: "active",
      authProvider: "email",
      isEmailVerified: true,
    });
    playerId = player._id.toString();

    // Create Admin
    const admin = await User.create({
      firstName: "Reward",
      lastName: "Admin",
      username: `radmin_${Date.now()}`,
      email: `radmin_${Date.now()}@skillhill.internal`,
      password: hashedPassword,
      role: "admin",
      accountStatus: "active",
      authProvider: "email",
      isEmailVerified: true,
    });
    adminId = admin._id.toString();

    // Login Player
    const playerLogin = await request(app)
      .post("/api/auth/login")
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .send({ login: player.email, password: "Password123!" });
    const pCookies = playerLogin.headers["set-cookie"];
    if (Array.isArray(pCookies)) {
      playerCookie = pCookies.map((c) => c.split(";")[0]).join("; ");
    }

    // Login Admin via dedicated admin endpoint
    const adminLogin = await request(app)
      .post("/api/admin/auth/login")
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .send({ login: admin.email, password: "Password123!" });
    expect(adminLogin.status).toBe(200);
    const aCookies = adminLogin.headers["set-cookie"];
    if (Array.isArray(aCookies)) {
      adminCookie = aCookies.map((c) => c.split(";")[0]).join("; ");
    }
  });

  afterAll(async () => {
    await User.deleteMany({
      _id: { $in: [new mongoose.Types.ObjectId(playerId), new mongoose.Types.ObjectId(adminId)] },
    });
    await TypingChallenge.deleteMany({ userId: new mongoose.Types.ObjectId(playerId) });
    await UserRewardBalance.deleteMany({ userId: new mongoose.Types.ObjectId(playerId) });
    await RewardLedgerEntry.deleteMany({ userId: new mongoose.Types.ObjectId(playerId) });
    await RedemptionRequest.deleteMany({ userId: new mongoose.Types.ObjectId(playerId) });
    await disconnectMongo();
  });

  it("1. Public/Guest can issue a challenge and verify typing score without earning persistent points", async () => {
    // Issue challenge as guest
    const issueRes = await request(app)
      .post("/api/typing-rewards/challenge")
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .send({ category: "programming", durationSeconds: 60 });

    expect(issueRes.status).toBe(200);
    expect(issueRes.body.success).toBe(true);
    expect(issueRes.body.data.challengeId).toBeDefined();
    expect(issueRes.body.data.text.length).toBeGreaterThan(20);

    const challenge = issueRes.body.data;

    // Verify challenge as guest
    const verifyRes = await request(app)
      .post("/api/typing-rewards/verify")
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .send({
        challengeId: challenge.challengeId,
        typedText: challenge.text, // 100% accurate
        clientElapsedSeconds: 60,
      });

    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.success).toBe(true);
    expect(verifyRes.body.data.attempt.accuracy).toBe(100);
    expect(verifyRes.body.data.attempt.wpm).toBeGreaterThan(0);
    // Unauthenticated visitor does not receive persistent points
    expect(verifyRes.body.data.pointsAwarded).toBe(0);
  });

  it("2. Authenticated player completes challenge and earns points based on formula and caps", async () => {
    // Issue challenge for authenticated player
    const issueRes = await request(app)
      .post("/api/typing-rewards/challenge")
      .set("Cookie", playerCookie)
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .send({ category: "programming", durationSeconds: 60 });

    expect(issueRes.status).toBe(200);
    const challenge = issueRes.body.data;

    // Verify challenge with perfect typing
    const verifyRes = await request(app)
      .post("/api/typing-rewards/verify")
      .set("Cookie", playerCookie)
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .send({
        challengeId: challenge.challengeId,
        typedText: challenge.text,
        clientElapsedSeconds: 60,
      });

    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.data.isEligible).toBe(true);
    expect(verifyRes.body.data.pointsAwarded).toBeGreaterThan(0);
    expect(verifyRes.body.data.currentBalance).toBe(verifyRes.body.data.pointsAwarded);
    expect(verifyRes.body.data.estimatedRupees).toBeGreaterThan(0);

    // Verify immutable ledger entry exists
    const ledgerEntry = await RewardLedgerEntry.findOne({
      userId: new mongoose.Types.ObjectId(playerId),
      type: "earn_typing",
      referenceId: challenge.challengeId,
    });
    expect(ledgerEntry).not.toBeNull();
    expect(ledgerEntry!.pointsDelta).toBe(verifyRes.body.data.pointsAwarded);
    expect(ledgerEntry!.balanceAfter).toBe(verifyRes.body.data.currentBalance);
  });

  it("3. Replay attack rejection: completing the same challenge a second time is rejected", async () => {
    // Issue challenge
    const issueRes = await request(app)
      .post("/api/typing-rewards/challenge")
      .set("Cookie", playerCookie)
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .send({ category: "general", durationSeconds: 30 });

    const challenge = issueRes.body.data;

    // First completion succeeds
    const firstRes = await request(app)
      .post("/api/typing-rewards/verify")
      .set("Cookie", playerCookie)
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .send({
        challengeId: challenge.challengeId,
        typedText: challenge.text,
        clientElapsedSeconds: 30,
      });
    expect(firstRes.status).toBe(200);

    // Replay attempt fails with 400
    const replayRes = await request(app)
      .post("/api/typing-rewards/verify")
      .set("Cookie", playerCookie)
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .send({
        challengeId: challenge.challengeId,
        typedText: challenge.text,
        clientElapsedSeconds: 30,
      });
    expect(replayRes.status).toBe(400);
    expect(replayRes.body.error.message).toContain("already completed");
  });

  it("4. Low accuracy (< minAccuracy 85%) awards 0 points with explicit reason", async () => {
    const issueRes = await request(app)
      .post("/api/typing-rewards/challenge")
      .set("Cookie", playerCookie)
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .send({ category: "literature", durationSeconds: 30 });

    const challenge = issueRes.body.data;

    // Deliberately messy typing resulting in very low accuracy
    const messyText = challenge.text
      .split("")
      .map((c: string, idx: number) => (idx % 2 === 0 ? "x" : c))
      .join("");

    const verifyRes = await request(app)
      .post("/api/typing-rewards/verify")
      .set("Cookie", playerCookie)
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .send({
        challengeId: challenge.challengeId,
        typedText: messyText,
        clientElapsedSeconds: 30,
      });

    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.data.isEligible).toBe(false);
    expect(verifyRes.body.data.pointsAwarded).toBe(0);
    expect(verifyRes.body.data.eligibilityReason).toContain("Accuracy");
  });

  it("5. Player reward summary accurately reflects balance, daily cap, and active tiers", async () => {
    const summaryRes = await request(app)
      .get("/api/typing-rewards/summary")
      .set("Cookie", playerCookie);

    expect(summaryRes.status).toBe(200);
    expect(summaryRes.body.data.availablePoints).toBeGreaterThan(0);
    expect(summaryRes.body.data.activeTiers.length).toBeGreaterThanOrEqual(3);
    expect(summaryRes.body.data.dailyCap).toBeGreaterThanOrEqual(200);
    expect(summaryRes.body.data.dailyRemaining).toBeLessThanOrEqual(summaryRes.body.data.dailyCap);
  });

  it("6. Redemption workflow: atomic debit and rejection of insufficient balance", async () => {
    // Check current balance
    const balanceDoc = await UserRewardBalance.findOne({ userId: new mongoose.Types.ObjectId(playerId) });
    const currentPoints = balanceDoc ? balanceDoc.availablePoints : 0;

    // Attempting to redeem more points than available is rejected with 400
    const excessiveRedemption = await request(app)
      .post("/api/typing-rewards/redeem")
      .set("Cookie", playerCookie)
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .send({ tierPoints: 500 }); // Assuming player has < 500 points

    expect(excessiveRedemption.status).toBe(400);
    expect(excessiveRedemption.body.error.message).toContain("Insufficient available points");

    // Credit player enough points for 100 pt redemption to test successful redemption
    await UserRewardBalance.updateOne(
      { userId: new mongoose.Types.ObjectId(playerId) },
      { $inc: { availablePoints: 100 } }
    );

    const validRedeemRes = await request(app)
      .post("/api/typing-rewards/redeem")
      .set("Cookie", playerCookie)
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .send({ tierPoints: 100 });

    expect(validRedeemRes.status).toBe(201);
    expect(validRedeemRes.body.data.status).toBe("pending");
    expect(validRedeemRes.body.data.points).toBe(100);
    expect(validRedeemRes.body.data.amountRupees).toBe(10);

    // Verify points were deducted
    const afterBalance = await UserRewardBalance.findOne({ userId: new mongoose.Types.ObjectId(playerId) });
    expect(afterBalance!.availablePoints).toBe(currentPoints); // Was currentPoints + 100 - 100
  });

  it("7. Admin Management: rule versioning and redemption approval/rejection with refund", async () => {
    // 1. Non-admin is rejected from admin routes
    const nonAdminRes = await request(app)
      .get("/api/admin/rewards/config")
      .set("Cookie", playerCookie);
    expect([401, 403]).toContain(nonAdminRes.status);

    // 2. Admin retrieves active config
    const configRes = await request(app)
      .get("/api/admin/rewards/config")
      .set("Cookie", adminCookie);
    expect(configRes.status).toBe(200);
    expect(configRes.body.data.version).toBeGreaterThanOrEqual(1);

    const currentVersion = configRes.body.data.version;

    // 3. Admin updates config to create new Version
    const updateRes = await request(app)
      .put("/api/admin/rewards/config")
      .set("Cookie", adminCookie)
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .send({
        minAccuracy: 80,
        minDurationSeconds: 15,
        maxPointsPerAttempt: 60,
        maxPointsPerDay: 250,
        pointsMultiplier: 1,
        tiers: [
          { points: 100, amountPaise: 1000, isActive: true, label: "Tier 1 - ₹10" },
          { points: 250, amountPaise: 2500, isActive: true, label: "Tier 2 - ₹25" },
          { points: 500, amountPaise: 5000, isActive: true, label: "Tier 3 - ₹50" },
          { points: 1000, amountPaise: 12000, isActive: true, label: "Tier 4 - ₹120" },
        ],
        changeReason: "Added Tier 4 milestone bonus",
      });

    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.version).toBe(currentVersion + 1);
    expect(updateRes.body.data.tiers.length).toBe(4);

    // 4. Admin lists pending redemptions
    const redemptionsList = await request(app)
      .get("/api/admin/rewards/redemptions?status=pending")
      .set("Cookie", adminCookie);
    expect(redemptionsList.status).toBe(200);
    expect(redemptionsList.body.data.length).toBeGreaterThan(0);

    const pendingRequest = redemptionsList.body.data[0];

    // 5. Admin rejects request with reason -> Points refunded automatically
    const balanceBeforeReject = await UserRewardBalance.findOne({
      userId: new mongoose.Types.ObjectId(playerId),
    });

    const rejectRes = await request(app)
      .patch(`/api/admin/rewards/redemptions/${pendingRequest.id}`)
      .set("Cookie", adminCookie)
      .set("Origin", "http://localhost:3000")
      .set("X-SkillHill-Client", "1")
      .send({
        action: "reject",
        rejectionReason: "Account verification required before first payout",
      });

    expect(rejectRes.status).toBe(200);
    expect(rejectRes.body.data.status).toBe("rejected");

    // Verify refund in UserRewardBalance
    const balanceAfterReject = await UserRewardBalance.findOne({
      userId: new mongoose.Types.ObjectId(playerId),
    });
    expect(balanceAfterReject!.availablePoints).toBe(
      balanceBeforeReject!.availablePoints + pendingRequest.points
    );

    // Verify refund ledger transaction
    const refundLedger = await RewardLedgerEntry.findOne({
      userId: new mongoose.Types.ObjectId(playerId),
      type: "redeem_refund",
      referenceId: pendingRequest.id,
    });
    expect(refundLedger).not.toBeNull();
    expect(refundLedger!.pointsDelta).toBe(pendingRequest.points);
  });
});
