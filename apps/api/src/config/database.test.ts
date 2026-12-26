import { describe, it, expect, vi, beforeEach } from "vitest";
import mongoose from "mongoose";
import { connectMongo, disconnectMongo, isMongoConnected, isReplicaSet } from "./database.js";

vi.mock("./env.js", () => ({
  getEnv: vi.fn().mockReturnValue({
    NODE_ENV: "test",
    MONGODB_URI: "mongodb://localhost:27017/test_skillhill",
  }),
}));

describe("Database Configuration & Lifecycle Management", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should fail fast with descriptive diagnostic if connection fails", async () => {
    vi.spyOn(mongoose, "connect").mockRejectedValueOnce(new Error("Connection timeout"));

    await expect(connectMongo()).rejects.toThrow("[DATABASE STARTUP FAILURE]");
  });

  it("should handle graceful disconnect without leaking open connections", async () => {
    const disconnectSpy = vi.spyOn(mongoose, "disconnect").mockResolvedValueOnce();

    // Set connection state to connected
    Object.defineProperty(mongoose.connection, "readyState", {
      value: 1,
      configurable: true,
    });

    await disconnectMongo();
    expect(disconnectSpy).toHaveBeenCalled();
  });

  it("should accurately reflect MongoDB connection state", () => {
    Object.defineProperty(mongoose.connection, "readyState", {
      value: 0,
      configurable: true,
    });
    expect(isMongoConnected()).toBe(false);

    Object.defineProperty(mongoose.connection, "readyState", {
      value: 1,
      configurable: true,
    });
    expect(isMongoConnected()).toBe(true);
  });

  it("should return false for isReplicaSet when not connected", async () => {
    Object.defineProperty(mongoose.connection, "readyState", {
      value: 0,
      configurable: true,
    });
    const result = await isReplicaSet();
    expect(result).toBe(false);
  });
});
