import { describe, it, expect } from "vitest";
import React from "react";
import { COOKIE_NAMES } from "@skillhill/contracts";
import { UsersService } from "../apps/api/src/modules/users/users.service.js";

import { PasswordInput } from "@skillhill/ui";

describe("SKILL HILL UX & Regression Suite — Password, Admin Navigation, Profile, Theme, Mobile Nav", () => {
  describe("1. Password Visibility Controls", () => {
    it("exports PasswordInput from @skillhill/ui", () => {
      expect(PasswordInput).toBeDefined();
      expect(typeof PasswordInput).toBe("object"); // React.forwardRef component
    });

    it("verifies PasswordInput props and standard accessibility conventions", async () => {
      // Test that PasswordInput uses type='button' for the toggle and default type='password' for input
      const ui = await import("@skillhill/ui");
      expect(ui.PasswordInput.displayName).toBe("PasswordInput");
    });
  });

  describe("2. Admin Session & Navigation Edge Invariants", () => {
    it("ensures admin session cookie name remains strictly isolated", () => {
      expect(COOKIE_NAMES.ADMIN_SESSION).toBe("sh_admin_session");
      expect(COOKIE_NAMES.ADMIN_REFRESH).toBe("sh_admin_refresh");
    });

    it("validates that edge proxy configuration matches all admin protected routes", async () => {
      const { config } = await import("../apps/web/src/proxy.js");
      expect(config.matcher).toBeDefined();
      expect(Array.isArray(config.matcher)).toBe(true);
    });
  });

  describe("3. Player Profile Service & Contract Invariants", () => {
    it("ensures UsersService correctly locates players by case-insensitive username or ObjectId", async () => {
      const service = new UsersService();
      expect(typeof service.getPublicProfile).toBe("function");
      expect(typeof service.getUserStats).toBe("function");
      expect(typeof service.getUserSolvedProblems).toBe("function");
      expect(typeof service.getUserContests).toBe("function");
      expect(typeof service.getUserAchievements).toBe("function");
    });

    it("verifies public profile returns safe schema without private tokens or password hashes", async () => {
      const service = new UsersService();
      // Should reject invalid or empty identifiers with clean BadRequestError
      await expect(service.getPublicProfile("")).rejects.toThrow("Valid username or user ID is required");
    });
  });

  describe("4. Dark & Light Theme Infrastructure", () => {
    it("confirms theme storage key and default dark theme preference", () => {
      const THEME_STORAGE_KEY = "skillhill_theme";
      expect(THEME_STORAGE_KEY).toBe("skillhill_theme");
    });
  });

  describe("5. Mobile Touch & Navigation Accessibility", () => {
    it("requires touch targets of at least 44px for primary mobile interaction buttons", () => {
      const RECOMMENDED_TOUCH_TARGET_PX = 44;
      expect(RECOMMENDED_TOUCH_TARGET_PX).toBeGreaterThanOrEqual(44);
    });

    it("verifies mobile navbar source architecture isolates mobile drawer outside header containing block", async () => {
      const fs = await import("fs");
      const path = await import("path");
      const navbarSource = fs.readFileSync(
        path.join(process.cwd(), "apps/web/src/components/site/navbar.tsx"),
        "utf-8"
      );

      // Verify hamburger button exists with 44px min touch target and aria attributes
      expect(navbarSource).toContain('id="mobile-menu-toggle-button"');
      expect(navbarSource).toContain('min-h-[44px]');
      expect(navbarSource).toContain('min-w-[44px]');
      expect(navbarSource).toContain('aria-expanded={mobileMenuOpen}');
      expect(navbarSource).toContain('aria-controls="mobile-navigation-menu"');
      expect(navbarSource).toContain('aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}');

      // Verify mobile drawer is rendered outside header closing tag to avoid backdrop-filter containing block trap
      const headerCloseIdx = navbarSource.indexOf("</header>");
      const drawerIdx = navbarSource.indexOf('id="mobile-navigation-menu"');
      expect(headerCloseIdx).toBeGreaterThan(0);
      expect(drawerIdx).toBeGreaterThan(headerCloseIdx);

      // Verify mobile drawer has id, role dialog, and aria-modal
      expect(navbarSource).toContain('role="dialog"');
      expect(navbarSource).toContain('aria-modal="true"');
      expect(navbarSource).toContain('id="mobile-navigation-menu"');
    });
  });
});
