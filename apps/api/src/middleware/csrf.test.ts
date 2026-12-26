import { describe, it, expect, vi } from "vitest";
import { csrfProtection } from "./csrf.js";
import { ForbiddenError } from "./error-handler.js";

describe("CSRF Protection Middleware", () => {
  const next = vi.fn();

  it("should allow safe read-only methods (GET, HEAD) without CSRF checks", () => {
    const req: any = {
      method: "GET",
      path: "/api/auth/me",
      headers: {},
    };
    const res: any = {};

    csrfProtection(req, res, next);
    expect(next).toHaveBeenCalledWith();
  });

  it("should bypass CSRF checks for OAuth callback endpoints", () => {
    const req: any = {
      method: "POST",
      path: "/api/auth/oauth/google/callback",
      headers: {},
    };
    const res: any = {};

    csrfProtection(req, res, next);
    expect(next).toHaveBeenCalledWith();
  });

  it("should reject cookie-authenticated state-changing request if Origin and Referer are missing", () => {
    const req: any = {
      method: "POST",
      path: "/api/auth/logout",
      headers: {},
      cookies: { sh_user_session: "some_token" },
    };
    const res: any = {};

    expect(() => csrfProtection(req, res, next)).toThrow(ForbiddenError);
  });

  it("should reject request with untrusted Origin header", () => {
    const req: any = {
      method: "POST",
      path: "/api/auth/login",
      headers: {
        origin: "https://malicious-attacker.com",
        "x-skillhill-client": "1",
      },
      cookies: {},
    };
    const res: any = {};

    expect(() => csrfProtection(req, res, next)).toThrow(ForbiddenError);
  });

  it("should reject request missing X-SkillHill-Client header", () => {
    const req: any = {
      method: "POST",
      path: "/api/auth/login",
      headers: {
        origin: "http://localhost:3000",
      },
      cookies: {},
    };
    const res: any = {};

    expect(() => csrfProtection(req, res, next)).toThrow(ForbiddenError);
  });

  it("should allow state-changing request with valid Origin and X-SkillHill-Client header", () => {
    const req: any = {
      method: "POST",
      path: "/api/auth/login",
      headers: {
        origin: "http://localhost:3000",
        "x-skillhill-client": "1",
      },
      cookies: {},
    };
    const res: any = {};

    csrfProtection(req, res, next);
    expect(next).toHaveBeenCalledWith();
  });
});
