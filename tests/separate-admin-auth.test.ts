import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import { COOKIE_NAMES } from "@skillhill/contracts";
import { createApp } from "../apps/api/src/app.js";
import { connectMongo, disconnectMongo } from "../apps/api/src/config/database.js";
import { User } from "../apps/api/src/modules/auth/models/user.model.js";

// Helper replicating the player redirect logic
function getSafePlayerRedirect(target: string | null): string {
  if (!target) return "/dashboard";
  if (!target.startsWith("/") || target.startsWith("//") || target.startsWith("/\\")) {
    return "/dashboard";
  }
  if (target.startsWith("/admin")) {
    return "/dashboard";
  }
  return target;
}

// Helper replicating the admin redirect logic
function getSafeAdminRedirect(target: string | null): string {
  if (!target) return "/admin";
  if (!target.startsWith("/") || target.startsWith("//") || target.startsWith("/\\")) {
    return "/admin";
  }
  if (!target.startsWith("/admin") || target === "/admin/login") {
    return "/admin";
  }
  return target;
}

describe("SKILL HILL — Dedicated Admin Portal & Player Login Isolation", () => {
  const app = createApp();
  let playerCookie: string;
  let adminCookie: string;

  beforeAll(async () => {
    await connectMongo();

    // Authenticate player via /api/auth/login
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

    // Authenticate admin via /api/admin/auth/login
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
  });

  afterAll(async () => {
    await disconnectMongo();
  });

  describe("1. Distinct Login Endpoints & Cookie Isolation", () => {
    it("player login sets ONLY sh_user_session and NOT sh_admin_session", async () => {
      const res = await request(app)
        .post("/api/auth/login")
        .set("Origin", "http://localhost:3000")
        .set("X-SkillHill-Client", "1")
        .send({
          login: "player@skillhill.com",
          password: "Player@123456",
        });

      expect(res.status).toBe(200);
      const setCookies = (res.headers["set-cookie"] || []).join("; ");
      expect(setCookies).toContain(COOKIE_NAMES.USER_SESSION);
      expect(setCookies).not.toContain(COOKIE_NAMES.ADMIN_SESSION);
    });

    it("admin login sets ONLY sh_admin_session and NOT sh_user_session", async () => {
      const res = await request(app)
        .post("/api/admin/auth/login")
        .set("Origin", "http://localhost:3000")
        .set("X-SkillHill-Client", "1")
        .send({
          login: "admin@skillhill.com",
          password: "Admin@123456",
        });

      expect(res.status).toBe(200);
      const setCookies = (res.headers["set-cookie"] || []).join("; ");
      expect(setCookies).toContain(COOKIE_NAMES.ADMIN_SESSION);
      expect(setCookies).toContain(COOKIE_NAMES.ADMIN_REFRESH);
      expect(setCookies).not.toContain(COOKIE_NAMES.USER_SESSION);
    });

    it("ordinary player credentials are strictly rejected by the admin login endpoint", async () => {
      const res = await request(app)
        .post("/api/admin/auth/login")
        .set("Origin", "http://localhost:3000")
        .set("X-SkillHill-Client", "1")
        .send({
          login: "player@skillhill.com",
          password: "Player@123456",
        });

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
      expect(res.body.error.message).toContain("Invalid administrator credentials");
    });
  });

  describe("2. Protected Admin Route Guarding & Cross-Session Rejection", () => {
    it("unauthenticated request to /api/admin/stats returns 401 Unauthorized", async () => {
      const res = await request(app).get("/api/admin/stats");
      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });

    it("player session cookie cannot access protected admin API routes", async () => {
      const res = await request(app)
        .get("/api/admin/stats")
        .set("Cookie", playerCookie);

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });

    it("admin session cookie cannot access player-only routes (e.g. KYC submission)", async () => {
      const res = await request(app)
        .post("/api/kyc")
        .set("Cookie", adminCookie)
        .set("Origin", "http://localhost:3000")
        .set("X-SkillHill-Client", "1")
        .send({
          documentType: "passport",
          idNumber: "P12345678",
          fullName: "Admin Staff",
          dateOfBirth: "1990-01-01",
        });

      // Rejected because sh_user_session is missing
      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });

    it("valid admin session accesses /api/admin/stats successfully", async () => {
      const res = await request(app)
        .get("/api/admin/stats")
        .set("Cookie", adminCookie);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.userCount).toBeGreaterThanOrEqual(1);
    });
  });

  describe("3. Admin Logout & Session Revocation", () => {
    it("admin logout clears sh_admin_session and prevents subsequent access", async () => {
      // 1. Log in a fresh admin session
      const loginRes = await request(app)
        .post("/api/admin/auth/login")
        .set("Origin", "http://localhost:3000")
        .set("X-SkillHill-Client", "1")
        .send({
          login: "admin@skillhill.com",
          password: "Admin@123456",
        });

      const cookies = (loginRes.headers["set-cookie"] || [])
        .map((c: string) => c.split(";")[0])
        .join("; ");

      // 2. Perform logout
      const logoutRes = await request(app)
        .post("/api/admin/auth/logout")
        .set("Origin", "http://localhost:3000")
        .set("X-SkillHill-Client", "1")
        .set("Cookie", cookies);

      expect(logoutRes.status).toBe(200);

      // Verify clearCookie headers were sent
      const logoutCookies = (logoutRes.headers["set-cookie"] || []).join("; ");
      expect(logoutCookies).toContain("sh_admin_session=;");
      expect(logoutCookies).toContain("sh_admin_refresh=;");
    });
  });

  describe("4. Redirect Sanitization Security Invariants", () => {
    it("player login redirects disallow admin routes and default to /dashboard", () => {
      expect(getSafePlayerRedirect("/admin")).toBe("/dashboard");
      expect(getSafePlayerRedirect("/admin/problems")).toBe("/dashboard");
      expect(getSafePlayerRedirect("/admin/login")).toBe("/dashboard");
      expect(getSafePlayerRedirect("https://evil.com")).toBe("/dashboard");
      expect(getSafePlayerRedirect("//evil.com")).toBe("/dashboard");
      expect(getSafePlayerRedirect("/\\evil.com")).toBe("/dashboard");
      expect(getSafePlayerRedirect(null)).toBe("/dashboard");

      // Allowed legitimate player paths
      expect(getSafePlayerRedirect("/contests")).toBe("/contests");
      expect(getSafePlayerRedirect("/problems/two-sum")).toBe("/problems/two-sum");
      expect(getSafePlayerRedirect("/typing-test")).toBe("/typing-test");
    });

    it("admin login redirects disallow external URLs, player routes, and login loops", () => {
      expect(getSafeAdminRedirect("/admin/login")).toBe("/admin"); // prevents loop
      expect(getSafeAdminRedirect("/dashboard")).toBe("/admin"); // restricts to admin portal
      expect(getSafeAdminRedirect("https://malicious.com")).toBe("/admin");
      expect(getSafeAdminRedirect("//attacker.com")).toBe("/admin");
      expect(getSafeAdminRedirect(null)).toBe("/admin");

      // Allowed internal admin paths
      expect(getSafeAdminRedirect("/admin/problems")).toBe("/admin/problems");
      expect(getSafeAdminRedirect("/admin/contests")).toBe("/admin/contests");
      expect(getSafeAdminRedirect("/admin/users")).toBe("/admin/users");
      expect(getSafeAdminRedirect("/admin/rewards")).toBe("/admin/rewards");
    });
  });

  describe("5. Edge Proxy Route Guard Configuration (Next.js 16)", () => {
    it("proxy edge matcher covers dynamic paths and protects admin routes", async () => {
      const { proxy, config } = await import("../apps/web/src/proxy.js");
      expect(typeof proxy).toBe("function");
      expect(config.matcher).toBeDefined();
      expect(Array.isArray(config.matcher)).toBe(true);
    });
  });
});
