import { describe, it, expect } from "vitest";
import { getWorkerEnv } from "./worker-env.js";
import { DEFAULT_SANDBOX_POLICY } from "../sandbox/sandbox-types.js";

describe("Judge Worker Environment & Sandbox Policy", () => {
  it("provides safe worker environment defaults", () => {
    const env = getWorkerEnv();
    expect(env.JUDGE_CONCURRENCY).toBeGreaterThan(0);
    expect(env.JUDGE_DEFAULT_TIMEOUT_MS).toBe(2000);
    expect(env.JUDGE_MAX_MEMORY_MB).toBe(256);
    expect(env.JUDGE_CPU_QUOTA).toBe(1.0);
  });

  it("enforces strict non-root and zero-network sandbox defaults", () => {
    expect(DEFAULT_SANDBOX_POLICY.networkMode).toBe("none");
    expect(DEFAULT_SANDBOX_POLICY.readOnlyRoot).toBe(true);
    expect(DEFAULT_SANDBOX_POLICY.userUid).toBe(1000);
    expect(DEFAULT_SANDBOX_POLICY.userGid).toBe(1000);
    expect(DEFAULT_SANDBOX_POLICY.noNewPrivileges).toBe(true);
    expect(DEFAULT_SANDBOX_POLICY.capDrop).toEqual(["ALL"]);
    expect(DEFAULT_SANDBOX_POLICY.memoryLimitMb).toBe(256);
    expect(DEFAULT_SANDBOX_POLICY.tmpfsMountSizeMb).toBe(64);
  });
});
