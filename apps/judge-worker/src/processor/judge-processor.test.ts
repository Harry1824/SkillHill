import { describe, it, expect, beforeAll, afterAll } from "vitest";
import mongoose from "mongoose";
import { JudgeProcessor } from "./judge-processor.js";
import { Problem } from "../models/problem.model.js";
import { Submission } from "../models/submission.model.js";
import { recoverStaleSubmissions } from "../worker.js";

const MONGO_URI = process.env.MONGODB_URI || "mongodb://localhost:27017/skillhill";

describe("JudgeProcessor Isolated Evaluation & Verdict Engine", { timeout: 15000 }, () => {
  const processor = new JudgeProcessor();
  let testProblemId: mongoose.Types.ObjectId;
  const mockUserId = new mongoose.Types.ObjectId();

  beforeAll(async () => {
    await mongoose.connect(MONGO_URI);

    // Create a temporary isolated test problem
    const problem = await Problem.findOneAndUpdate(
      { slug: "judge-test-sum" },
      {
        title: "Judge Test Sum",
        slug: "judge-test-sum",
        description: "Given two space-separated integers, output their sum.",
        difficulty: "easy",
        tags: ["math"],
        inputFormat: "a b",
        outputFormat: "sum",
        constraints: "-1000 <= a, b <= 1000",
        timeLimitMs: 1500,
        memoryLimitMb: 256,
        testCases: [
          { input: "10 20\n", expectedOutput: "30", isSample: true },
          { input: "-5 15\n", expectedOutput: "10", isSample: false },
          { input: "0 0\n", expectedOutput: "0", isSample: false },
        ],
        isPublished: true,
      },
      { upsert: true, new: true }
    );

    testProblemId = problem._id;
  });

  afterAll(async () => {
    // Cleanup temporary test problem and submissions
    await Problem.deleteOne({ _id: testProblemId });
    await Submission.deleteMany({ problemId: testProblemId });
    await mongoose.disconnect();
  });

  it("evaluates correct Python solution and awards Accepted verdict", async () => {
    const submission = await Submission.create({
      userId: mockUserId,
      problemId: testProblemId,
      language: "python",
      code: `
import sys
parts = sys.stdin.read().strip().split()
if len(parts) >= 2:
    print(int(parts[0]) + int(parts[1]))
`,
      verdict: "queued",
      executionTimeMs: 0,
      memoryUsedMb: 0,
      passedTestCases: 0,
      totalTestCases: 3,
    });

    const evaluated = await processor.processSubmission(submission._id.toString());
    expect(evaluated).not.toBeNull();
    expect(evaluated!.verdict).toBe("accepted");
    expect(evaluated!.passedTestCases).toBe(3);
    expect(evaluated!.totalTestCases).toBe(3);
    expect(evaluated!.executionTimeMs).toBeGreaterThan(0);
    expect(evaluated!.testCaseResults.length).toBe(3);
    expect(evaluated!.testCaseResults[0].passed).toBe(true);
    expect(evaluated!.testCaseResults[1].passed).toBe(true);
    expect(evaluated!.testCaseResults[2].passed).toBe(true);
  });

  it("detects wrong answer and awards Wrong Answer verdict", async () => {
    const submission = await Submission.create({
      userId: mockUserId,
      problemId: testProblemId,
      language: "python",
      code: `print("99999")`,
      verdict: "queued",
      executionTimeMs: 0,
      memoryUsedMb: 0,
      passedTestCases: 0,
      totalTestCases: 3,
    });

    const evaluated = await processor.processSubmission(submission._id.toString());
    expect(evaluated).not.toBeNull();
    expect(evaluated!.verdict).toBe("wrong_answer");
    expect(evaluated!.passedTestCases).toBe(0);
  });

  it("detects runtime exceptions and awards Runtime Error verdict", async () => {
    const submission = await Submission.create({
      userId: mockUserId,
      problemId: testProblemId,
      language: "python",
      code: `raise ValueError("Unexpected error during execution")`,
      verdict: "queued",
      executionTimeMs: 0,
      memoryUsedMb: 0,
      passedTestCases: 0,
      totalTestCases: 3,
    });

    const evaluated = await processor.processSubmission(submission._id.toString());
    expect(evaluated).not.toBeNull();
    expect(evaluated!.verdict).toBe("runtime_error");
    expect(evaluated!.testCaseResults[0].error).toContain("ValueError");
  });

  it("detects infinite loop and awards Time Limit Exceeded verdict", async () => {
    const submission = await Submission.create({
      userId: mockUserId,
      problemId: testProblemId,
      language: "python",
      code: `
import time
time.sleep(10)
print("done")
`,
      verdict: "queued",
      executionTimeMs: 0,
      memoryUsedMb: 0,
      passedTestCases: 0,
      totalTestCases: 3,
    });

    const evaluated = await processor.processSubmission(submission._id.toString());
    expect(evaluated).not.toBeNull();
    expect(evaluated!.verdict).toBe("time_limit_exceeded");
  }, 15000);

  it("handles compilation errors gracefully on compiled languages", async () => {
    const submission = await Submission.create({
      userId: mockUserId,
      problemId: testProblemId,
      language: "cpp",
      code: `invalid c++ syntax !!!`,
      verdict: "queued",
      executionTimeMs: 0,
      memoryUsedMb: 0,
      passedTestCases: 0,
      totalTestCases: 3,
    });

    const evaluated = await processor.processSubmission(submission._id.toString());
    expect(evaluated).not.toBeNull();
    expect(evaluated!.verdict).toBe("compilation_error");
    expect(evaluated!.compilationError).toBeDefined();
  });

  it("is idempotent: duplicate dispatch will not re-claim an already-judged submission", async () => {
    const submission = await Submission.create({
      userId: mockUserId,
      problemId: testProblemId,
      language: "python",
      code: `print("30")`,
      verdict: "queued",
      executionTimeMs: 0,
      memoryUsedMb: 0,
      passedTestCases: 0,
      totalTestCases: 3,
    });

    // First processing
    const firstResult = await processor.processSubmission(submission._id.toString());
    expect(firstResult!.verdict).toBeDefined();

    // Second duplicate processing attempt
    const secondResult = await processor.processSubmission(submission._id.toString());
    // Should return existing without re-evaluating or erroring
    expect(secondResult!._id.toString()).toBe(submission._id.toString());
    expect(secondResult!.verdict).toBe(firstResult!.verdict);
  });

  it("detects memory limit exceeded when program exceeds memory quota", async () => {
    const submission = await Submission.create({
      userId: mockUserId,
      problemId: testProblemId,
      language: "python",
      code: `raise MemoryError("Out of memory simulated allocation")`,
      verdict: "queued",
      executionTimeMs: 0,
      memoryUsedMb: 0,
      passedTestCases: 0,
      totalTestCases: 3,
    });

    const evaluated = await processor.processSubmission(submission._id.toString());
    expect(evaluated).not.toBeNull();
    expect(evaluated!.verdict).toBe("memory_limit_exceeded");
  });

  it("safely bounds excessive stdout output to 512 KB", async () => {
    const submission = await Submission.create({
      userId: mockUserId,
      problemId: testProblemId,
      language: "python",
      code: `print("A" * 1000000)`,
      verdict: "queued",
      executionTimeMs: 0,
      memoryUsedMb: 0,
      passedTestCases: 0,
      totalTestCases: 3,
    });

    const evaluated = await processor.processSubmission(submission._id.toString());
    expect(evaluated).not.toBeNull();
    expect(evaluated!.verdict).toBe("wrong_answer");
    const sampleCase = evaluated!.testCaseResults.find((tc) => tc.isSample);
    expect(sampleCase).toBeDefined();
    expect(sampleCase!.actualOutput).toContain("[Output limit exceeded: truncated]");
    expect(sampleCase!.actualOutput!.length).toBeLessThan(600000);
  });

  it("executes JavaScript solutions accurately", async () => {
    const submission = await Submission.create({
      userId: mockUserId,
      problemId: testProblemId,
      language: "javascript",
      code: `
const fs = require('fs');
const input = fs.readFileSync(0, 'utf-8').trim().split(/\\s+/);
if (input.length >= 2) {
  console.log(parseInt(input[0]) + parseInt(input[1]));
}
`,
      verdict: "queued",
      executionTimeMs: 0,
      memoryUsedMb: 0,
      passedTestCases: 0,
      totalTestCases: 3,
    });

    const evaluated = await processor.processSubmission(submission._id.toString());
    expect(evaluated).not.toBeNull();
    expect(evaluated!.verdict).toBe("accepted");
    expect(evaluated!.passedTestCases).toBe(3);
  });

  it("executes Java solutions accurately using host javac/java", async () => {
    const submission = await Submission.create({
      userId: mockUserId,
      problemId: testProblemId,
      language: "java",
      code: `
import java.util.Scanner;
public class Solution {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        if (sc.hasNextInt()) {
            int a = sc.nextInt();
            int b = sc.nextInt();
            System.out.println(a + b);
        }
    }
}
`,
      verdict: "queued",
      executionTimeMs: 0,
      memoryUsedMb: 0,
      passedTestCases: 0,
      totalTestCases: 3,
    });

    const evaluated = await processor.processSubmission(submission._id.toString());
    expect(evaluated).not.toBeNull();
    expect(evaluated!.verdict).toBe("accepted");
    expect(evaluated!.passedTestCases).toBe(3);
  });

  it("recovers stale running submissions that crashed or timed out", async () => {
    const staleSubmission = await Submission.create({
      userId: mockUserId,
      problemId: testProblemId,
      language: "python",
      code: `print("30")`,
      verdict: "running",
      executionTimeMs: 0,
      memoryUsedMb: 0,
      passedTestCases: 0,
      totalTestCases: 3,
      retryCount: 0,
    });

    // Force updatedAt to 40 seconds ago (disabling auto-timestamps)
    await Submission.updateOne(
      { _id: staleSubmission._id },
      { $set: { updatedAt: new Date(Date.now() - 40000) } },
      { timestamps: false }
    );

    const recoveredCount = await recoverStaleSubmissions(30000);
    expect(recoveredCount).toBeGreaterThanOrEqual(1);

    const reloaded = await Submission.findById(staleSubmission._id);
    expect(reloaded!.verdict).toBe("queued");
    expect(reloaded!.retryCount).toBe(1);
  });

  it("handles concurrent submissions concurrently without sandbox file collisions", async () => {
    const [sub1, sub2] = await Promise.all([
      Submission.create({
        userId: mockUserId,
        problemId: testProblemId,
        language: "python",
        code: `
import sys
parts = sys.stdin.read().strip().split()
if len(parts) >= 2:
    print(int(parts[0]) + int(parts[1]))
`,
        verdict: "queued",
        executionTimeMs: 0,
        memoryUsedMb: 0,
        passedTestCases: 0,
        totalTestCases: 3,
      }),
      Submission.create({
        userId: mockUserId,
        problemId: testProblemId,
        language: "javascript",
        code: `
const fs = require('fs');
const input = fs.readFileSync(0, 'utf-8').trim().split(/\\s+/);
if (input.length >= 2) {
  console.log(parseInt(input[0]) + parseInt(input[1]));
}
`,
        verdict: "queued",
        executionTimeMs: 0,
        memoryUsedMb: 0,
        passedTestCases: 0,
        totalTestCases: 3,
      }),
    ]);

    const [res1, res2] = await Promise.all([
      processor.processSubmission(sub1._id.toString()),
      processor.processSubmission(sub2._id.toString()),
    ]);

    expect(res1!.verdict).toBe("accepted");
    expect(res2!.verdict).toBe("accepted");
    expect(res1!._id.toString()).not.toBe(res2!._id.toString());
  });
});
