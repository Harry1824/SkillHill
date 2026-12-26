import { describe, it, expect, vi } from "vitest";
import { setAuthCookies, clearAuthCookies } from "./cookie.utils.js";
import { COOKIE_NAMES } from "@skillhill/contracts";

describe("Cookie Utilities — Attributes, Scoping, and Context Isolation", () => {
  it("should set player cookies with correct attributes and path boundaries", () => {
    const mockRes: any = {
      cookie: vi.fn(),
      clearCookie: vi.fn(),
    };

    setAuthCookies(mockRes, "player", "test_access_jwt", "test_raw_refresh");

    expect(mockRes.cookie).toHaveBeenCalledTimes(2);

    // 1. Player access token cookie: Path /
    expect(mockRes.cookie).toHaveBeenCalledWith(
      COOKIE_NAMES.USER_SESSION,
      "test_access_jwt",
      expect.objectContaining({
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge: 15 * 60 * 1000,
      })
    );

    // 2. Player refresh token cookie: Path /api/auth
    expect(mockRes.cookie).toHaveBeenCalledWith(
      COOKIE_NAMES.USER_REFRESH,
      "test_raw_refresh",
      expect.objectContaining({
        httpOnly: true,
        sameSite: "lax",
        path: "/api/auth",
        maxAge: 7 * 24 * 60 * 60 * 1000,
      })
    );
  });

  it("should set admin cookies with narrow /api/admin/auth refresh path boundary", () => {
    const mockRes: any = {
      cookie: vi.fn(),
      clearCookie: vi.fn(),
    };

    setAuthCookies(mockRes, "admin", "admin_access_jwt", "admin_raw_refresh");

    expect(mockRes.cookie).toHaveBeenCalledTimes(2);

    // 1. Admin access cookie: Path /
    expect(mockRes.cookie).toHaveBeenCalledWith(
      COOKIE_NAMES.ADMIN_SESSION,
      "admin_access_jwt",
      expect.objectContaining({
        httpOnly: true,
        sameSite: "lax",
        path: "/",
      })
    );

    // 2. Admin refresh cookie: Path /api/admin/auth
    expect(mockRes.cookie).toHaveBeenCalledWith(
      COOKIE_NAMES.ADMIN_REFRESH,
      "admin_raw_refresh",
      expect.objectContaining({
        httpOnly: true,
        sameSite: "lax",
        path: "/api/admin/auth",
      })
    );
  });

  it("should clear player cookies using exact matching paths", () => {
    const mockRes: any = {
      cookie: vi.fn(),
      clearCookie: vi.fn(),
    };

    clearAuthCookies(mockRes, "player");

    expect(mockRes.clearCookie).toHaveBeenCalledTimes(2);
    expect(mockRes.clearCookie).toHaveBeenCalledWith(
      COOKIE_NAMES.USER_SESSION,
      expect.objectContaining({ path: "/" })
    );
    expect(mockRes.clearCookie).toHaveBeenCalledWith(
      COOKIE_NAMES.USER_REFRESH,
      expect.objectContaining({ path: "/api/auth" })
    );
  });

  it("should clear admin cookies without affecting player cookies", () => {
    const mockRes: any = {
      cookie: vi.fn(),
      clearCookie: vi.fn(),
    };

    clearAuthCookies(mockRes, "admin");

    expect(mockRes.clearCookie).toHaveBeenCalledTimes(2);
    expect(mockRes.clearCookie).toHaveBeenCalledWith(
      COOKIE_NAMES.ADMIN_SESSION,
      expect.objectContaining({ path: "/" })
    );
    expect(mockRes.clearCookie).toHaveBeenCalledWith(
      COOKIE_NAMES.ADMIN_REFRESH,
      expect.objectContaining({ path: "/api/admin/auth" })
    );
  });
});
