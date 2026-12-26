import type { ProgrammingLanguage, SubmissionVerdict } from "@skillhill/contracts";

export interface SandboxSecurityPolicy {
  networkMode: "none";
  readOnlyRoot: boolean;
  userUid: number;
  userGid: number;
  capDrop: string[];
  noNewPrivileges: boolean;
  pidsLimit: number;
  memoryLimitMb: number;
  memorySwapMb: number;
  cpuQuota: number;
  tmpfsMountSizeMb: number;
}

export const DEFAULT_SANDBOX_POLICY: SandboxSecurityPolicy = {
  networkMode: "none",
  readOnlyRoot: true,
  userUid: 1000,
  userGid: 1000,
  capDrop: ["ALL"],
  noNewPrivileges: true,
  pidsLimit: 50,
  memoryLimitMb: 256,
  memorySwapMb: 256,
  cpuQuota: 1.0,
  tmpfsMountSizeMb: 64,
};

export interface ExecutionRequest {
  submissionId: string;
  language: ProgrammingLanguage;
  sourceCode: string;
  stdin: string;
  timeLimitMs: number;
  memoryLimitMb: number;
}

export interface ExecutionResult {
  submissionId: string;
  verdict: SubmissionVerdict;
  stdout: string;
  stderr: string;
  executionTimeMs: number;
  memoryUsedMb: number;
  exitCode: number;
  timedOut: boolean;
  oomKilled: boolean;
}
