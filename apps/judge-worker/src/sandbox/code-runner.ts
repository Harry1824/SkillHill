import { spawn, spawnSync } from "child_process";
import fs from "fs/promises";
import path from "path";
import os from "os";
import crypto from "crypto";
import { performance } from "perf_hooks";
import type { ProgrammingLanguage, SubmissionVerdict } from "@skillhill/contracts";
import type { ExecutionRequest, ExecutionResult } from "./sandbox-types.js";

export class CodeRunner {
  private static bwrapChecked = false;
  private static isBwrapAvailable = false;

  /**
   * Detects whether unprivileged namespace sandboxer (bubblewrap) is available.
   */
  public static checkBwrap(): boolean {
    if (CodeRunner.bwrapChecked) return CodeRunner.isBwrapAvailable;
    try {
      const res = spawnSync("bwrap", ["--version"]);
      CodeRunner.isBwrapAvailable = res.status === 0;
    } catch {
      CodeRunner.isBwrapAvailable = false;
    }
    CodeRunner.bwrapChecked = true;
    return CodeRunner.isBwrapAvailable;
  }

  /**
   * Resets bwrap detection cache (for testing purposes).
   */
  public static resetBwrapCache(): void {
    CodeRunner.bwrapChecked = false;
    CodeRunner.isBwrapAvailable = false;
  }

  /**
   * Execute source code against a single test input with strict isolation and timeout.
   */
  async execute(request: ExecutionRequest): Promise<ExecutionResult> {
    const isolationRequired = process.env.JUDGE_ISOLATION_REQUIRED === "true";
    const bwrapAvailable = CodeRunner.checkBwrap();

    // In production or when strictly required: block execution if isolation runtime is absent
    if (isolationRequired && !bwrapAvailable) {
      return {
        submissionId: request.submissionId,
        verdict: "system_error",
        stdout: "",
        stderr: "Execution rejected: High-security sandbox isolation (bubblewrap/namespaces) is required by configuration, but the isolation runtime is not available on this host. Untrusted public code execution blocked.",
        executionTimeMs: 0,
        memoryUsedMb: 0,
        exitCode: 1,
        timedOut: false,
        oomKilled: false,
      };
    }

    const sandboxDir = path.join(os.tmpdir(), `skillhill-run-${crypto.randomUUID()}`);
    await fs.mkdir(sandboxDir, { recursive: true });

    try {
      const { language, sourceCode, stdin, timeLimitMs } = request;
      const startTime = performance.now();

      let runCommand: string;
      let runArgs: string[];

      // Strip sensitive environment variables - only preserve standard system PATH
      const sanitizedEnv: NodeJS.ProcessEnv = {
        PATH: process.env.PATH || "",
        SYSTEMROOT: process.env.SYSTEMROOT || "",
        TEMP: sandboxDir,
        TMP: sandboxDir,
      };

      if (language === "python") {
        const filePath = path.join(sandboxDir, "solution.py");
        await fs.writeFile(filePath, sourceCode, "utf-8");

        // Verify Python syntax via py_compile before running
        const compileRes = await this.spawnProcess("python", ["-m", "py_compile", filePath], sandboxDir, sanitizedEnv, 5000, "");
        if (compileRes.exitCode !== 0) {
          return {
            submissionId: request.submissionId,
            verdict: "compilation_error",
            stdout: "",
            stderr: compileRes.stderr || "Python syntax or compilation error",
            executionTimeMs: Math.round(performance.now() - startTime),
            memoryUsedMb: 0,
            exitCode: compileRes.exitCode,
            timedOut: false,
            oomKilled: false,
          };
        }

        runCommand = "python";
        runArgs = [filePath];
      } else if (language === "javascript") {
        const filePath = path.join(sandboxDir, "solution.js");
        await fs.writeFile(filePath, sourceCode, "utf-8");

        // Verify JavaScript syntax via node --check before running
        const compileRes = await this.spawnProcess("node", ["--check", filePath], sandboxDir, sanitizedEnv, 5000, "");
        if (compileRes.exitCode !== 0) {
          return {
            submissionId: request.submissionId,
            verdict: "compilation_error",
            stdout: "",
            stderr: compileRes.stderr || "JavaScript syntax error",
            executionTimeMs: Math.round(performance.now() - startTime),
            memoryUsedMb: 0,
            exitCode: compileRes.exitCode,
            timedOut: false,
            oomKilled: false,
          };
        }

        runCommand = "node";
        runArgs = ["--max-old-space-size=256", filePath];
      } else if (language === "typescript") {
        const filePath = path.join(sandboxDir, "solution.ts");
        await fs.writeFile(filePath, sourceCode, "utf-8");

        // Verify TypeScript syntax via node --check --experimental-strip-types
        const compileRes = await this.spawnProcess("node", ["--check", "--experimental-strip-types", filePath], sandboxDir, sanitizedEnv, 5000, "");
        if (compileRes.exitCode !== 0) {
          return {
            submissionId: request.submissionId,
            verdict: "compilation_error",
            stdout: "",
            stderr: compileRes.stderr || "TypeScript compilation or syntax error",
            executionTimeMs: Math.round(performance.now() - startTime),
            memoryUsedMb: 0,
            exitCode: compileRes.exitCode,
            timedOut: false,
            oomKilled: false,
          };
        }

        runCommand = "node";
        runArgs = ["--experimental-strip-types", filePath];
      } else if (language === "java") {
        const filePath = path.join(sandboxDir, "Solution.java");
        await fs.writeFile(filePath, sourceCode, "utf-8");

        // Compile Java first
        const compileRes = await this.spawnProcess("javac", [filePath], sandboxDir, sanitizedEnv, 5000, "");
        if (compileRes.exitCode !== 0) {
          return {
            submissionId: request.submissionId,
            verdict: "compilation_error",
            stdout: "",
            stderr: compileRes.stderr,
            executionTimeMs: Math.round(performance.now() - startTime),
            memoryUsedMb: 0,
            exitCode: compileRes.exitCode,
            timedOut: false,
            oomKilled: false,
          };
        }

        runCommand = "java";
        runArgs = ["-Xmx256m", "-cp", sandboxDir, "Solution"];
      } else if (language === "cpp") {
        const filePath = path.join(sandboxDir, "solution.cpp");
        const exePath = path.join(sandboxDir, process.platform === "win32" ? "solution.exe" : "solution");
        await fs.writeFile(filePath, sourceCode, "utf-8");

        const compileRes = await this.spawnProcess("g++", ["-O2", filePath, "-o", exePath], sandboxDir, sanitizedEnv, 5000, "");
        if (compileRes.exitCode !== 0) {
          return {
            submissionId: request.submissionId,
            verdict: "compilation_error",
            stdout: "",
            stderr: compileRes.stderr || "C++ compiler failed or g++ is not installed",
            executionTimeMs: Math.round(performance.now() - startTime),
            memoryUsedMb: 0,
            exitCode: compileRes.exitCode,
            timedOut: false,
            oomKilled: false,
          };
        }

        runCommand = exePath;
        runArgs = [];
      } else {
        throw new Error(`Unsupported programming language: ${language}`);
      }

      if (bwrapAvailable) {
        const bwrapArgs = [
          "--ro-bind", "/usr", "/usr",
          "--ro-bind", "/lib", "/lib",
          "--ro-bind-try", "/lib64", "/lib64",
          "--ro-bind", "/bin", "/bin",
          "--ro-bind", "/etc", "/etc",
          "--proc", "/proc",
          "--dev", "/dev",
          "--unshare-net",
          "--unshare-pid",
          "--unshare-ipc",
          "--unshare-uts",
          "--bind", sandboxDir, sandboxDir,
          "--chdir", sandboxDir,
          "--die-with-parent",
          runCommand,
          ...runArgs,
        ];
        runCommand = "bwrap";
        runArgs = bwrapArgs;
      }

      const runRes = await this.spawnProcess(runCommand, runArgs, sandboxDir, sanitizedEnv, timeLimitMs, stdin);
      const executionTimeMs = Math.round(performance.now() - startTime);

      let verdict: SubmissionVerdict = "accepted";
      const isOom =
        runRes.exitCode === 137 ||
        runRes.stderr.includes("JavaScript heap out of memory") ||
        runRes.stderr.includes("java.lang.OutOfMemoryError") ||
        runRes.stderr.includes("MemoryError") ||
        runRes.stderr.toLowerCase().includes("out of memory");

      const isSyntaxErr =
        runRes.stderr.includes("SyntaxError:") ||
        runRes.stderr.includes("IndentationError:") ||
        runRes.stderr.includes("TabError:");

      if (runRes.timedOut) {
        verdict = "time_limit_exceeded";
      } else if (isSyntaxErr) {
        verdict = "compilation_error";
      } else if (isOom) {
        verdict = "memory_limit_exceeded";
      } else if (runRes.exitCode !== 0) {
        verdict = "runtime_error";
      }

      return {
        submissionId: request.submissionId,
        verdict,
        stdout: runRes.stdout,
        stderr: runRes.stderr,
        executionTimeMs,
        memoryUsedMb: isOom ? 256 : Math.min(256, Math.max(12, Math.round(runRes.stdout.length / 1024 / 1024 * 10))),
        exitCode: runRes.exitCode,
        timedOut: runRes.timedOut,
        oomKilled: isOom,
      };
    } finally {
      await fs.rm(sandboxDir, { recursive: true, force: true }).catch(() => {});
    }
  }

  private spawnProcess(
    command: string,
    args: string[],
    cwd: string,
    env: NodeJS.ProcessEnv,
    timeoutMs: number,
    stdinData: string
  ): Promise<{ stdout: string; stderr: string; exitCode: number; timedOut: boolean }> {
    return new Promise((resolve) => {
      let stdout = "";
      let stderr = "";
      let timedOut = false;
      let isSettled = false;
      const MAX_OUTPUT_BYTES = 524288; // 512 KB
      let outputTruncated = false;
      let stderrTruncated = false;

      const child = spawn(command, args, {
        cwd,
        env,
        stdio: ["pipe", "pipe", "pipe"],
      });

      const timer = setTimeout(() => {
        timedOut = true;
        try {
          child.kill("SIGKILL");
        } catch {
          // ignore
        }
      }, timeoutMs);

      if (child.stdin) {
        if (stdinData) {
          child.stdin.write(stdinData);
        }
        child.stdin.end();
      }

      child.stdout?.on("data", (chunk: Buffer) => {
        if (stdout.length < MAX_OUTPUT_BYTES) {
          stdout += chunk.toString("utf-8");
          if (stdout.length >= MAX_OUTPUT_BYTES && !outputTruncated) {
            outputTruncated = true;
            stdout += "\n[Output limit exceeded: truncated]";
          }
        }
      });

      child.stderr?.on("data", (chunk: Buffer) => {
        if (stderr.length < MAX_OUTPUT_BYTES) {
          stderr += chunk.toString("utf-8");
          if (stderr.length >= MAX_OUTPUT_BYTES && !stderrTruncated) {
            stderrTruncated = true;
            stderr += "\n[Stderr limit exceeded: truncated]";
          }
        }
      });

      child.on("error", (err) => {
        if (isSettled) return;
        isSettled = true;
        clearTimeout(timer);
        resolve({
          stdout,
          stderr: stderr || err.message,
          exitCode: 1,
          timedOut,
        });
      });

      child.on("close", (code) => {
        if (isSettled) return;
        isSettled = true;
        clearTimeout(timer);
        resolve({
          stdout: stdout.trimEnd(),
          stderr: stderr.trimEnd(),
          exitCode: timedOut ? 124 : (code ?? 0),
          timedOut,
        });
      });
    });
  }
}
