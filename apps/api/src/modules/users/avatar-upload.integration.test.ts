import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";
import { createApp } from "../../app.js";
import { User } from "../auth/models/user.model.js";
import { SessionRepository } from "../auth/repositories/session.repository.js";
import { generateAccessToken } from "../auth/utils/token.utils.js";
import { COOKIE_NAMES } from "@skillhill/contracts";
import { setAvatarStorageAdapterForTesting } from "./storage/avatar-storage.js";
import sharp from "sharp";

describe("Profile Photo Upload, Avatar Storage & Lifecycle Pipeline", () => {
  const app = createApp();

  const testUserId = "65f1a2b3c4d5e6f7a8b9c099";
  const testUserToken = generateAccessToken({
    userId: testUserId,
    username: "avatar_tester",
    role: "user",
    familyId: "test-family-123",
    context: "player",
  });

  const mockStorageUpload = vi.fn();
  const mockStorageDelete = vi.fn();

  function mockFindUser(userDoc: any) {
    vi.spyOn(User, "findById").mockReturnValue({
      read: vi.fn().mockReturnValue({
        exec: vi.fn().mockResolvedValue(userDoc),
      }),
      exec: vi.fn().mockResolvedValue(userDoc),
      then: (resolve: any, reject: any) => Promise.resolve(userDoc).then(resolve, reject),
    } as any);
  }

  const defaultUserDoc = {
    _id: testUserId,
    firstName: "Player",
    lastName: "One",
    username: "avatar_tester",
    email: "player1@example.com",
    role: "user",
    accountStatus: "active",
    googleAvatarUrl: undefined,
    githubAvatarUrl: undefined,
    customAvatarUrl: undefined,
    customAvatarKey: undefined,
    avatarUrl: undefined,
    save: vi.fn().mockResolvedValue(true),
  };

  beforeEach(() => {
    vi.clearAllMocks();

    vi.spyOn(SessionRepository.prototype, "verifySessionFamily").mockResolvedValue({
      isValid: true,
      family: {
        familyId: "test-family-123",
        userId: testUserId,
        context: "player",
      } as any,
    });

    mockFindUser({ ...defaultUserDoc });

    setAvatarStorageAdapterForTesting({
      upload: mockStorageUpload.mockResolvedValue({
        url: "https://storage.skillhill.dev/avatars/new-avatar.webp",
        key: "new-avatar-key",
      }),
      delete: mockStorageDelete.mockResolvedValue(undefined),
    });
  });

  // Helper to generate real valid image buffer using sharp
  async function createValidImageBuffer(format: "png" | "jpeg" | "webp", width = 100, height = 100): Promise<Buffer> {
    const s = sharp({
      create: {
        width,
        height,
        channels: 4,
        background: { r: 255, g: 100, b: 50, alpha: 1 },
      },
    });
    if (format === "png") return s.png().toBuffer();
    if (format === "jpeg") return s.jpeg().toBuffer();
    return s.webp().toBuffer();
  }

  describe("Authentication & Authorization Constraints", () => {
    it("should reject avatar upload if not authenticated", async () => {
      const pngBuffer = await createValidImageBuffer("png");
      const res = await request(app)
        .post("/api/users/profile/avatar")
        .set("Origin", "http://localhost:3000")
        .set("X-SkillHill-Client", "1")
        .attach("avatar", pngBuffer, "photo.png");

      expect(res.status).toBe(401);
      expect(res.body.error.message).toContain("Authentication required");
    });

    it("should reject avatar removal if not authenticated", async () => {
      const res = await request(app)
        .delete("/api/users/profile/avatar")
        .set("Origin", "http://localhost:3000")
        .set("X-SkillHill-Client", "1");

      expect(res.status).toBe(401);
      expect(res.body.error.message).toContain("Authentication required");
    });
  });

  describe("Content Validation & Magic Byte Defense", () => {
    it("should reject disguised file (text file with .png extension)", async () => {
      const fakeImageBuffer = Buffer.from("<html><script>alert(1)</script></html>", "utf-8");

      const res = await request(app)
        .post("/api/users/profile/avatar")
        .set("Cookie", [`${COOKIE_NAMES.USER_SESSION}=${testUserToken}`])
        .set("Origin", "http://localhost:3000")
        .set("X-SkillHill-Client", "1")
        .attach("avatar", fakeImageBuffer, "malicious.png");

      expect(res.status).toBe(400);
      expect(res.body.error.message).toContain("Invalid or unsupported image file");
    });

    it("should reject upload exceeding 5 MB limit", async () => {
      // 5.5 MB dummy buffer
      const oversizedBuffer = Buffer.alloc(5.5 * 1024 * 1024);

      const res = await request(app)
        .post("/api/users/profile/avatar")
        .set("Cookie", [`${COOKIE_NAMES.USER_SESSION}=${testUserToken}`])
        .set("Origin", "http://localhost:3000")
        .set("X-SkillHill-Client", "1")
        .attach("avatar", oversizedBuffer, "huge.jpg");

      expect(res.status).toBe(400);
      expect(res.body.error.message).toContain("5 MB");
    });
  });

  describe("Avatar Upload, Normalization & Storage Lifecycle", () => {
    it("should upload valid PNG, normalize via sharp, persist to storage adapter, and return custom avatar", async () => {
      const pngBuffer = await createValidImageBuffer("png", 800, 600);

      const mockUserDoc = {
        _id: testUserId,
        firstName: "Player",
        lastName: "One",
        username: "avatar_tester",
        email: "player1@example.com",
        role: "user",
        accountStatus: "active",
        googleAvatarUrl: "https://lh3.googleusercontent.com/photo.jpg",
        avatarUrl: "https://lh3.googleusercontent.com/photo.jpg",
        customAvatarUrl: undefined as string | undefined,
        customAvatarKey: undefined as string | undefined,
        save: vi.fn().mockResolvedValue(true),
      };

      mockFindUser(mockUserDoc);

      const res = await request(app)
        .post("/api/users/profile/avatar")
        .set("Cookie", [`${COOKIE_NAMES.USER_SESSION}=${testUserToken}`])
        .set("Origin", "http://localhost:3000")
        .set("X-SkillHill-Client", "1")
        .attach("avatar", pngBuffer, "avatar.png");

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.user.avatarUrl).toBe("https://storage.skillhill.dev/avatars/new-avatar.webp");
      expect(res.body.user.customAvatarUrl).toBe("https://storage.skillhill.dev/avatars/new-avatar.webp");
      expect(res.body.user.googleAvatarUrl).toBe("https://lh3.googleusercontent.com/photo.jpg");

      // Verify storage adapter was called with normalized buffer
      expect(mockStorageUpload).toHaveBeenCalledTimes(1);
      const passedBuffer = mockStorageUpload.mock.calls[0][0];
      expect(Buffer.isBuffer(passedBuffer)).toBe(true);

      // Verify sharp normalization resulted in webp
      const metadata = await sharp(passedBuffer).metadata();
      expect(metadata.format).toBe("webp");
      expect(metadata.width).toBe(400);
      expect(metadata.height).toBe(400);

      // Verify user document was saved with updated keys
      expect(mockUserDoc.customAvatarUrl).toBe("https://storage.skillhill.dev/avatars/new-avatar.webp");
      expect(mockUserDoc.customAvatarKey).toBe("new-avatar-key");
      expect(mockUserDoc.save).toHaveBeenCalled();
    });

    it("should safely delete previous custom avatar when replacing with a new one", async () => {
      const webpBuffer = await createValidImageBuffer("webp", 300, 300);

      const mockUserWithExistingCustom = {
        _id: testUserId,
        username: "avatar_tester",
        email: "player1@example.com",
        role: "user",
        accountStatus: "active",
        customAvatarUrl: "https://storage.skillhill.dev/avatars/old-custom.webp",
        customAvatarKey: "old-custom-key",
        avatarUrl: "https://storage.skillhill.dev/avatars/old-custom.webp",
        save: vi.fn().mockResolvedValue(true),
      };

      mockFindUser(mockUserWithExistingCustom);
      vi.spyOn(User, "exists").mockResolvedValue(null as any); // Not shared by another user

      const res = await request(app)
        .post("/api/users/profile/avatar")
        .set("Cookie", [`${COOKIE_NAMES.USER_SESSION}=${testUserToken}`])
        .set("Origin", "http://localhost:3000")
        .set("X-SkillHill-Client", "1")
        .attach("avatar", webpBuffer, "new.webp");

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);

      // Verify old custom avatar was deleted from storage
      expect(mockStorageDelete).toHaveBeenCalledWith("old-custom-key");
    });

    it("should remove custom avatar and revert to provider image (Google/GitHub)", async () => {
      const mockUserWithCustomAndGoogle = {
        _id: testUserId,
        username: "avatar_tester",
        email: "player1@example.com",
        role: "user",
        accountStatus: "active",
        googleAvatarUrl: "https://lh3.googleusercontent.com/original-google-photo.jpg",
        customAvatarUrl: "https://storage.skillhill.dev/avatars/my-custom.webp",
        customAvatarKey: "my-custom-key",
        avatarUrl: "https://storage.skillhill.dev/avatars/my-custom.webp",
        save: vi.fn().mockResolvedValue(true),
      };

      mockFindUser(mockUserWithCustomAndGoogle);
      vi.spyOn(User, "exists").mockResolvedValue(null as any);

      const res = await request(app)
        .delete("/api/users/profile/avatar")
        .set("Cookie", [`${COOKIE_NAMES.USER_SESSION}=${testUserToken}`])
        .set("Origin", "http://localhost:3000")
        .set("X-SkillHill-Client", "1");

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);

      // Effective avatar must now revert to Google photo!
      expect(res.body.user.avatarUrl).toBe("https://lh3.googleusercontent.com/original-google-photo.jpg");
      expect(res.body.user.customAvatarUrl).toBeUndefined();
      expect(res.body.user.googleAvatarUrl).toBe("https://lh3.googleusercontent.com/original-google-photo.jpg");

      // Verify custom image was cleaned up from storage
      expect(mockStorageDelete).toHaveBeenCalledWith("my-custom-key");
      expect(mockUserWithCustomAndGoogle.customAvatarUrl).toBeUndefined();
      expect(mockUserWithCustomAndGoogle.customAvatarKey).toBeUndefined();
      expect(mockUserWithCustomAndGoogle.save).toHaveBeenCalled();
    });
  });
});
