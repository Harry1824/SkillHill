import { describe, it, expect } from "vitest";
import { CodeRunner } from "./code-runner.js";

describe("CodeRunner Sandbox Execution", () => {
  const runner = new CodeRunner();

  it("successfully executes Python 3 code and captures stdout", async () => {
    const result = await runner.execute({
      submissionId: "test-py-1",
      language: "python",
      sourceCode: `
import sys
input_data = sys.stdin.read().strip()
nums = [int(x) for x in input_data.split()]
print(sum(nums))
      `,
      stdin: "5 10 20\n",
      timeLimitMs: 2000,
      memoryLimitMb: 256,
    });

    expect(result.exitCode).toBe(0);
    expect(result.timedOut).toBe(false);
    expect(result.stdout.trim()).toBe("35");
    expect(result.verdict).toBe("accepted");
  });

  it("successfully executes JavaScript (Node.js) code", async () => {
    const result = await runner.execute({
      submissionId: "test-js-1",
      language: "javascript",
      sourceCode: `
const fs = require('fs');
const input = fs.readFileSync(0, 'utf-8').trim();
console.log(input.toUpperCase());
      `,
      stdin: "hello skillhill\n",
      timeLimitMs: 2000,
      memoryLimitMb: 256,
    });

    expect(result.exitCode).toBe(0);
    expect(result.stdout.trim()).toBe("HELLO SKILLHILL");
    expect(result.verdict).toBe("accepted");
  });

  it("detects runtime errors and captures traceback", async () => {
    const result = await runner.execute({
      submissionId: "test-py-err",
      language: "python",
      sourceCode: `
print(1 / 0)
      `,
      stdin: "",
      timeLimitMs: 2000,
      memoryLimitMb: 256,
    });

    expect(result.exitCode).not.toBe(0);
    expect(result.verdict).toBe("runtime_error");
    expect(result.stderr).toContain("ZeroDivisionError");
  });

  it("enforces time limits and flags time_limit_exceeded (TLE)", async () => {
    const result = await runner.execute({
      submissionId: "test-py-tle",
      language: "python",
      sourceCode: `
import time
time.sleep(5)
print("Finished")
      `,
      stdin: "",
      timeLimitMs: 500, // 500ms timeout
      memoryLimitMb: 256,
    });

    expect(result.timedOut).toBe(true);
    expect(result.verdict).toBe("time_limit_exceeded");
  });

  it("classifies Python syntax errors as compilation_error rather than runtime_error", async () => {
    const result = await runner.execute({
      submissionId: "test-py-syntax",
      language: "python",
      sourceCode: `
def broken(
  print("Missing closing parenthesis and colon"
      `,
      stdin: "",
      timeLimitMs: 2000,
      memoryLimitMb: 256,
    });

    expect(result.verdict).toBe("compilation_error");
    expect(result.stderr).toMatch(/syntax|SyntaxError|compilation/i);
  });

  it("classifies JavaScript syntax errors as compilation_error", async () => {
    const result = await runner.execute({
      submissionId: "test-js-syntax",
      language: "javascript",
      sourceCode: `
function broken() {
  const x = ;
}
      `,
      stdin: "",
      timeLimitMs: 2000,
      memoryLimitMb: 256,
    });

    expect(result.verdict).toBe("compilation_error");
    expect(result.stderr).toMatch(/syntax|SyntaxError/i);
  });

  it("classifies TypeScript syntax errors as compilation_error", async () => {
    const result = await runner.execute({
      submissionId: "test-ts-syntax",
      language: "typescript",
      sourceCode: `
const invalid = ;
      `,
      stdin: "",
      timeLimitMs: 2000,
      memoryLimitMb: 256,
    });

    expect(result.verdict).toBe("compilation_error");
    expect(result.stderr).toMatch(/syntax|SyntaxError/i);
  });

  it("isolates sensitive host environment variables from child process", async () => {
    // Set a dummy secret in the current worker process
    process.env.MONGODB_URI = "mongodb://secret-db:27017/prod";
    process.env.JWT_ACCESS_SECRET = "super-secret-jwt-key";
    process.env.ENCRYPTION_KEY = "0123456789abcdef0123456789abcdef";

    const result = await runner.execute({
      submissionId: "test-adversarial-env",
      language: "python",
      sourceCode: `
import os
print("MONGO:", os.environ.get("MONGODB_URI", "NOT_FOUND"))
print("JWT:", os.environ.get("JWT_ACCESS_SECRET", "NOT_FOUND"))
print("KEY:", os.environ.get("ENCRYPTION_KEY", "NOT_FOUND"))
      `,
      stdin: "",
      timeLimitMs: 2000,
      memoryLimitMb: 256,
    });

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain("MONGO: NOT_FOUND");
    expect(result.stdout).toContain("JWT: NOT_FOUND");
    expect(result.stdout).toContain("KEY: NOT_FOUND");
  });

  it("caps excessive output to prevent out-of-memory or flooding", async () => {
    const result = await runner.execute({
      submissionId: "test-adversarial-flood",
      language: "python",
      sourceCode: `
for i in range(50000):
    print("A" * 100)
      `,
      stdin: "",
      timeLimitMs: 3000,
      memoryLimitMb: 256,
    });

    expect(result.stdout.length).toBeLessThanOrEqual(1024 * 1024 + 200);
    expect(result.stdout).toContain("[Output limit exceeded: truncated]");
  });

  it("handles compilation errors gracefully", async () => {
    const result = await runner.execute({
      submissionId: "test-cpp-ce",
      language: "cpp",
      sourceCode: `int main() { invalid syntax here !@#$ }`,
      stdin: "",
      timeLimitMs: 2000,
      memoryLimitMb: 256,
    });

    expect(result.verdict).toBe("compilation_error");
    expect(result.stderr.length).toBeGreaterThan(0);
  });

  it("blocks execution when high-security sandbox is required but bwrap is absent", async () => {
    const prevRequired = process.env.JUDGE_ISOLATION_REQUIRED;
    process.env.JUDGE_ISOLATION_REQUIRED = "true";

    try {
      const result = await runner.execute({
        submissionId: "test-isolation-required",
        language: "python",
        sourceCode: `print("hello")`,
        stdin: "",
        timeLimitMs: 2000,
        memoryLimitMb: 256,
      });

      // On hosts without bwrap (e.g. Windows dev), this MUST be blocked
      if (!CodeRunner.checkBwrap()) {
        expect(result.verdict).toBe("system_error");
        expect(result.stderr).toContain("High-security sandbox isolation");
      }
    } finally {
      if (prevRequired !== undefined) {
        process.env.JUDGE_ISOLATION_REQUIRED = prevRequired;
      } else {
        delete process.env.JUDGE_ISOLATION_REQUIRED;
      }
    }
  });

  it("safely handles network connection attempts in user code", async () => {
    const result = await runner.execute({
      submissionId: "test-adversarial-network",
      language: "python",
      sourceCode: `
import urllib.request
try:
    urllib.request.urlopen("http://127.0.0.1:27017", timeout=1)
    print("NETWORK_CONNECTED")
except Exception as e:
    print("NETWORK_BLOCKED")
      `,
      stdin: "",
      timeLimitMs: 3000,
      memoryLimitMb: 256,
    });

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain("NETWORK_BLOCKED");
  });
});
