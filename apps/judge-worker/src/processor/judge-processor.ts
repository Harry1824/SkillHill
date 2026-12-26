import { CodeRunner } from "../sandbox/code-runner.js";
import { Submission, SubmissionDocument, ITestCaseResult } from "../models/submission.model.js";
import { Problem, ProblemDocument } from "../models/problem.model.js";
import { SubmissionVerdict } from "@skillhill/contracts";
import pino from "pino";

const logger = pino({ level: process.env.NODE_ENV === "test" ? "silent" : "info" });

function normalizeOutput(output: string): string {
  return output.replace(/\r\n/g, "\n").trim();
}

export class JudgeProcessor {
  private runner: CodeRunner;

  constructor() {
    this.runner = new CodeRunner();
  }

  /**
   * Process a single queued submission by ID.
   * Atomically claims the submission from "queued" to "running".
   */
  async processSubmission(submissionId: string): Promise<SubmissionDocument | null> {
    const submission = (await Submission.findOneAndUpdate(
      { _id: submissionId, verdict: "queued" },
      { $set: { verdict: "running" } },
      { new: true }
    ).exec()) as SubmissionDocument | null;

    if (!submission) {
      // Either already processed, being processed by another worker, or does not exist
      const existing = await Submission.findById(submissionId).exec();
      return existing as SubmissionDocument | null;
    }

    try {
      const problem = (await Problem.findById(submission.problemId).exec()) as ProblemDocument | null;
      if (!problem) {
        submission.verdict = "system_error";
        submission.compilationError = "Referenced problem statement not found";
        await submission.save();
        return submission;
      }

      const allTestCases = problem.testCases || [];
      const testCaseResults: ITestCaseResult[] = [];
      let passedCount = 0;
      let overallVerdict: SubmissionVerdict = "accepted";
      let maxTimeMs = 0;
      let maxMemMb = 0;
      let compError: string | undefined;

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
          actualOutput: tc.isSample ? result.stdout : undefined, // Hide raw output for secret cases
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

      // Atomically increment statistics on Problem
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
          timeMs: maxTimeMs,
        },
        "Submission judged successfully"
      );

      return submission;
    } catch (err: any) {
      logger.error({ err, submissionId }, "Unexpected error judging submission");
      try {
        submission.verdict = "system_error";
        submission.compilationError = err?.message || "Internal sandbox error occurred";
        await submission.save();
      } catch (saveErr) {
        logger.warn({ saveErr, submissionId }, "Failed to save system_error status on submission");
      }
      return submission;
    }
  }
}
