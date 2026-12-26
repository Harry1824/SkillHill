import { CodeRunner } from "./code-runner.js";
import { Submission, SubmissionDocument, ITestCaseResult } from "../models/submission.model.js";
import { Problem, ProblemDocument } from "../../problems/models/problem.model.js";
import { SubmissionVerdict, ProgrammingLanguage } from "@skillhill/contracts";
import { NotFoundError } from "../../../middleware/error-handler.js";
import { logger } from "../../../infrastructure/logger.js";

function normalizeOutput(output: string): string {
  return output.replace(/\r\n/g, "\n").trim();
}

export class JudgeService {
  private runner: CodeRunner;

  constructor() {
    this.runner = new CodeRunner();
  }

  /**
   * Run code against sample test cases or custom input (ephemeral run without persisting submission).
   */
  async runSample(
    problemId: string,
    language: ProgrammingLanguage,
    code: string,
    customInput?: string
  ): Promise<{
    verdict: SubmissionVerdict;
    executionTimeMs: number;
    memoryUsedMb: number;
    testCaseResults: ITestCaseResult[];
  }> {
    const problem = (await Problem.findById(problemId).exec()) as ProblemDocument | null;
    if (!problem) {
      throw new NotFoundError("Problem not found");
    }

    const testCasesToRun = customInput !== undefined
      ? [{ input: customInput, expectedOutput: "", isSample: true }]
      : problem.testCases.filter((tc) => tc.isSample);

    if (testCasesToRun.length === 0) {
      // Fallback to first test case if none marked as sample
      testCasesToRun.push(problem.testCases[0] || { input: "", expectedOutput: "", isSample: true });
    }

    const testCaseResults: ITestCaseResult[] = [];
    let overallVerdict: SubmissionVerdict = "accepted";
    let maxTimeMs = 0;
    let maxMemMb = 0;

    for (let i = 0; i < testCasesToRun.length; i++) {
      const tc = testCasesToRun[i];
      const result = await this.runner.execute({
        submissionId: `sample-${i}`,
        language,
        sourceCode: code,
        stdin: tc.input,
        timeLimitMs: problem.timeLimitMs || 2000,
        memoryLimitMb: problem.memoryLimitMb || 256,
      });

      maxTimeMs = Math.max(maxTimeMs, result.executionTimeMs);
      maxMemMb = Math.max(maxMemMb, result.memoryUsedMb);

      const actualTrimmed = normalizeOutput(result.stdout);
      const expectedTrimmed = normalizeOutput(tc.expectedOutput);
      const passed = result.verdict === "accepted" && (customInput !== undefined || actualTrimmed === expectedTrimmed);

      if (!passed && overallVerdict === "accepted") {
        overallVerdict = result.verdict !== "accepted" ? result.verdict : "wrong_answer";
      }

      testCaseResults.push({
        testCaseIndex: i + 1,
        isSample: true,
        passed,
        actualOutput: result.stdout,
        expectedOutput: tc.expectedOutput,
        executionTimeMs: result.executionTimeMs,
        memoryUsedMb: result.memoryUsedMb,
        error: result.stderr || undefined,
      });
    }

    return {
      verdict: overallVerdict,
      executionTimeMs: maxTimeMs,
      memoryUsedMb: maxMemMb,
      testCaseResults,
    };
  }

  /**
   * Authoritative submission evaluation against all test cases.
   */
  async evaluateSubmission(submissionId: string): Promise<SubmissionDocument> {
    const submission = (await Submission.findById(submissionId).exec()) as SubmissionDocument | null;
    if (!submission) {
      throw new NotFoundError("Submission not found");
    }

    const problem = (await Problem.findById(submission.problemId).exec()) as ProblemDocument | null;
    if (!problem) {
      throw new NotFoundError("Problem not found");
    }

    submission.verdict = "running";
    await submission.save();

    const testCaseResults: ITestCaseResult[] = [];
    let passedCount = 0;
    let overallVerdict: SubmissionVerdict = "accepted";
    let maxTimeMs = 0;
    let maxMemMb = 0;
    let compError: string | undefined;

    const allTestCases = problem.testCases || [];

    for (let i = 0; i < allTestCases.length; i++) {
      const tc = allTestCases[i];
      const result = await this.runner.execute({
        submissionId: submission._id.toString(),
        language: submission.language,
        sourceCode: submission.code,
        stdin: tc.input,
        timeLimitMs: problem.timeLimitMs || 2000,
        memoryLimitMb: problem.memoryLimitMb || 256,
      });

      maxTimeMs = Math.max(maxTimeMs, result.executionTimeMs);
      maxMemMb = Math.max(maxMemMb, result.memoryUsedMb);

      if (result.verdict === "compilation_error") {
        overallVerdict = "compilation_error";
        compError = result.stderr;
        testCaseResults.push({
          testCaseIndex: i + 1,
          isSample: tc.isSample,
          passed: false,
          executionTimeMs: result.executionTimeMs,
          memoryUsedMb: result.memoryUsedMb,
          error: result.stderr,
        });
        break;
      }

      const actualTrimmed = normalizeOutput(result.stdout);
      const expectedTrimmed = normalizeOutput(tc.expectedOutput);
      const passed = result.verdict === "accepted" && actualTrimmed === expectedTrimmed;

      if (passed) {
        passedCount++;
      } else if (overallVerdict === "accepted") {
        overallVerdict = result.verdict !== "accepted" ? result.verdict : "wrong_answer";
      }

      testCaseResults.push({
        testCaseIndex: i + 1,
        isSample: tc.isSample,
        passed,
        actualOutput: tc.isSample ? result.stdout : undefined, // Hide raw stdout for secret test cases
        expectedOutput: tc.isSample ? tc.expectedOutput : undefined,
        executionTimeMs: result.executionTimeMs,
        memoryUsedMb: result.memoryUsedMb,
        error: tc.isSample ? result.stderr || undefined : undefined,
      });
    }

    submission.verdict = overallVerdict;
    submission.executionTimeMs = maxTimeMs;
    submission.memoryUsedMb = maxMemMb;
    submission.passedTestCases = passedCount;
    submission.totalTestCases = allTestCases.length;
    submission.compilationError = compError;
    submission.testCaseResults = testCaseResults;
    await submission.save();

    // Increment solvedCount and submissionCount on Problem
    await Problem.findByIdAndUpdate(problem._id, {
      $inc: {
        submissionCount: 1,
        solvedCount: overallVerdict === "accepted" ? 1 : 0,
      },
    });

    logger.info(
      {
        submissionId: submission._id,
        verdict: submission.verdict,
        passed: `${passedCount}/${allTestCases.length}`,
      },
      "Submission evaluated successfully"
    );

    return submission;
  }
}
