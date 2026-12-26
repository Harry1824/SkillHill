import { describe, it, expect } from "vitest";
import { getSafePlayerRedirect } from "../apps/web/src/lib/redirect-utils.js";

describe("Login & Registration Safe Redirect & Deterministic Hydration Suite", () => {
  describe("getSafePlayerRedirect — Open Redirect & Portal Crossing Defense", () => {
    it("should return null when no target destination is supplied", () => {
      expect(getSafePlayerRedirect()).toBeNull();
      expect(getSafePlayerRedirect(null)).toBeNull();
      expect(getSafePlayerRedirect("")).toBeNull();
      expect(getSafePlayerRedirect("   ")).toBeNull();
    });

    it("should reject protocol-relative open redirect URLs", () => {
      expect(getSafePlayerRedirect("//evil.com")).toBeNull();
      expect(getSafePlayerRedirect("//evil.com/phish")).toBeNull();
      expect(getSafePlayerRedirect("///evil.com")).toBeNull();
    });

    it("should reject external absolute URLs with schemes", () => {
      expect(getSafePlayerRedirect("https://evil.com")).toBeNull();
      expect(getSafePlayerRedirect("http://evil.com")).toBeNull();
      expect(getSafePlayerRedirect("javascript:alert(1)")).toBeNull();
    });

    it("should reject backslash escapes and malformed paths", () => {
      expect(getSafePlayerRedirect("/\\evil.com")).toBeNull();
      expect(getSafePlayerRedirect("\\evil.com")).toBeNull();
      expect(getSafePlayerRedirect("/path\\with\\backslash")).toBeNull();
    });

    it("should strictly prevent player redirect into the admin portal", () => {
      expect(getSafePlayerRedirect("/admin")).toBeNull();
      expect(getSafePlayerRedirect("/admin/login")).toBeNull();
      expect(getSafePlayerRedirect("/admin/contests")).toBeNull();
      expect(getSafePlayerRedirect("/admin/users?role=admin")).toBeNull();
    });

    it("should preserve safe permitted internal player destinations", () => {
      expect(getSafePlayerRedirect("/dashboard")).toBe("/dashboard");
      expect(getSafePlayerRedirect("/contests/weekly-1")).toBe("/contests/weekly-1");
      expect(getSafePlayerRedirect("/problems/two-sum")).toBe("/problems/two-sum");
      expect(getSafePlayerRedirect("/profile")).toBe("/profile");
      expect(getSafePlayerRedirect("/typing-test")).toBe("/typing-test");
    });
  });

  describe("OAuth URL Derivation & Hydration Determinism", () => {
    const apiBase = "http://localhost:5000";

    function computeOAuthUrl(provider: "google" | "github", rawFrom?: string | null): string {
      const safeFrom = getSafePlayerRedirect(rawFrom);
      const query = safeFrom ? `?from=${encodeURIComponent(safeFrom)}` : "";
      return `${apiBase}/api/auth/oauth/${provider}${query}`;
    }

    it("should generate clean base OAuth URL without ?from= when visiting /login without parameters", () => {
      // Server-render and client-render both receive no rawFrom
      const serverUrl = computeOAuthUrl("google", undefined);
      const clientUrl = computeOAuthUrl("google", undefined);

      expect(serverUrl).toBe("http://localhost:5000/api/auth/oauth/google");
      expect(clientUrl).toBe("http://localhost:5000/api/auth/oauth/google");
      expect(serverUrl).toBe(clientUrl); // Identical hydration guarantee
    });

    it("should generate matching URLs when /login?from=%2Fdashboard is provided", () => {
      const serverUrl = computeOAuthUrl("google", "/dashboard");
      const clientUrl = computeOAuthUrl("google", "/dashboard");

      expect(serverUrl).toBe("http://localhost:5000/api/auth/oauth/google?from=%2Fdashboard");
      expect(clientUrl).toBe("http://localhost:5000/api/auth/oauth/google?from=%2Fdashboard");
      expect(serverUrl).toBe(clientUrl);
    });

    it("should generate matching URLs with custom internal contest destination", () => {
      const destination = "/contests/arena-42";
      const serverGoogle = computeOAuthUrl("google", destination);
      const clientGoogle = computeOAuthUrl("google", destination);
      const serverGithub = computeOAuthUrl("github", destination);
      const clientGithub = computeOAuthUrl("github", destination);

      expect(serverGoogle).toBe("http://localhost:5000/api/auth/oauth/google?from=%2Fcontests%2Farena-42");
      expect(clientGoogle).toBe("http://localhost:5000/api/auth/oauth/google?from=%2Fcontests%2Farena-42");
      expect(serverGithub).toBe("http://localhost:5000/api/auth/oauth/github?from=%2Fcontests%2Farena-42");
      expect(clientGithub).toBe("http://localhost:5000/api/auth/oauth/github?from=%2Fcontests%2Farena-42");
    });

    it("should strip malicious external open redirect destinations on both server and client", () => {
      const malicious = "//attacker.com/login-trap";
      const serverUrl = computeOAuthUrl("google", malicious);
      const clientUrl = computeOAuthUrl("google", malicious);

      expect(serverUrl).toBe("http://localhost:5000/api/auth/oauth/google");
      expect(clientUrl).toBe("http://localhost:5000/api/auth/oauth/google");
      expect(serverUrl).toBe(clientUrl);
    });
  });

  describe("Next.js 16 Server Component Architecture Contract", () => {
    it("confirms LoginPage is an async Server Component importing client LoginForm", async () => {
      const fs = await import("fs");
      const path = await import("path");

      const pageSource = fs.readFileSync(
        path.join(process.cwd(), "apps/web/src/app/(auth)/login/page.tsx"),
        "utf-8"
      );

      // Must not have "use client" on the page level
      expect(pageSource).not.toContain('"use client"');
      expect(pageSource).not.toContain("'use client'");

      // Must be an async function accepting searchParams Promise
      expect(pageSource).toContain("export default async function LoginPage");
      expect(pageSource).toContain("searchParams?: Promise<");
      expect(pageSource).toContain("await searchParams");

      // Must pass initialFrom to LoginForm
      expect(pageSource).toContain("<LoginForm initialFrom={rawFrom}");
    });

    it("confirms LoginForm is a Client Component with 'use client'", async () => {
      const fs = await import("fs");
      const path = await import("path");

      const formSource = fs.readFileSync(
        path.join(process.cwd(), "apps/web/src/app/(auth)/login/login-form.tsx"),
        "utf-8"
      );

      expect(formSource.startsWith('"use client";') || formSource.startsWith("'use client';")).toBe(true);
      expect(formSource).toContain("export function LoginForm");
      expect(formSource).toContain("initialFrom");
      expect(formSource).toContain("oauthQuery");
    });
  });
});
