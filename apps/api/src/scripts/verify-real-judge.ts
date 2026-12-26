
const API_BASE = "http://localhost:5000/api";

interface AuthResponse {
  success: boolean;
  data: {
    user: { id: string; username: string; email: string };
    accessToken: string;
  };
}

const DEFAULT_HEADERS = {
  "Content-Type": "application/json",
  "X-SkillHill-Client": "1",
  "Origin": "http://localhost:3000",
};

async function run() {
  console.log("=== STARTING REAL JUDGE & PLATFORM INTEGRATION VERIFICATION ===");

  // 1. Register & login a test player
  const testEmail = `judge_test_${Date.now()}@example.com`;
  const testUsername = `judge_user_${Date.now()}`;
  const testPassword = "Password123!";

  console.log(`\n1. Registering test player: ${testEmail}`);
  const regRes = await fetch(`${API_BASE}/auth/register`, {
    method: "POST",
    headers: DEFAULT_HEADERS,
    body: JSON.stringify({
      username: testUsername,
      email: testEmail,
      password: testPassword,
    }),
  });

  const regData = (await regRes.json()) as any;
  if (!regRes.ok) {
    throw new Error(`Registration failed: ${JSON.stringify(regData)}`);
  }
  const userId = regData.data.user.id;
  console.log(`   Registered successfully! UserId: ${userId}`);

  // Log in as test player
  const loginRes = await fetch(`${API_BASE}/auth/login`, {
    method: "POST",
    headers: DEFAULT_HEADERS,
    body: JSON.stringify({
      login: testEmail,
      password: testPassword,
    }),
  });
  const loginData = (await loginRes.json()) as any;
  if (!loginRes.ok) {
    throw new Error(`Login failed: ${JSON.stringify(loginData)}`);
  }
  const token = loginData.data.accessToken || loginRes.headers.get("authorization")?.replace("Bearer ", "") || "";
  const cookie = loginRes.headers.get("set-cookie") || "";
  console.log(`   Logged in successfully! Token received.`);

  // 2. Fetch Two Sum problem
  console.log("\n2. Fetching 'two-sum' problem...");
  const probRes = await fetch(`${API_BASE}/problems/two-sum`);
  const probData = (await probRes.json()) as any;
  const problemId = probData.data.id;
  console.log(`   Found Problem ID: ${problemId}, Title: ${probData.data.title}`);

  // Check that private test cases are NOT in public problem details
  const publicTestCases = probData.data.testCases || [];
  console.log(`   Public test case count: ${publicTestCases.length}`);
  const hasHiddenInPublic = publicTestCases.some((tc: any) => tc.isSample === false);
  if (hasHiddenInPublic) {
    throw new Error("SECURITY DEFECT: Private test cases exposed in public problem API!");
  } else {
    console.log("   [PASSED] Private test cases correctly hidden from public problem endpoint.");
  }

  // 3. Test Ephemeral Custom Input Run (/api/submissions/run)
  console.log("\n3. Testing custom-input run (/api/submissions/run)...");
  const runRes = await fetch(`${API_BASE}/submissions/run`, {
    method: "POST",
    headers: {
      ...DEFAULT_HEADERS,
      Authorization: `Bearer ${token}`,
      Cookie: cookie,
    },
    body: JSON.stringify({
      problemId,
      language: "python",
      code: `
import sys
lines = sys.stdin.read().strip().split('\\n')
nums = list(map(int, lines[0].split()))
target = int(lines[1])
lookup = {}
for i, n in enumerate(nums):
    diff = target - n
    if diff in lookup:
        print(f"{lookup[diff]} {i}")
        break
    lookup[n] = i
`,
      customInput: "2 7 11 15\n9",
    }),
  });

  const runResult = (await runRes.json()) as any;
  console.log(`   Run status: ${runRes.status}, Verdict: ${runResult.data?.verdict}`);
  console.log(`   Output: ${runResult.data?.testCaseResults?.[0]?.actualOutput?.trim()}`);
  if (runResult.data?.verdict !== "accepted" || runResult.data?.testCaseResults?.[0]?.actualOutput?.trim() !== "0 1") {
    throw new Error(`Custom input run failed: ${JSON.stringify(runResult)}`);
  }
  console.log("   [PASSED] Ephemeral custom input executed and returned expected output.");

  // Helper to submit and wait for verdict
  async function submitAndWait(label: string, language: string, code: string, expectedVerdict: string) {
    console.log(`\n4. Testing Submission: ${label} [Language: ${language}]...`);
    const subRes = await fetch(`${API_BASE}/submissions`, {
      method: "POST",
      headers: {
        ...DEFAULT_HEADERS,
        Authorization: `Bearer ${token}`,
        Cookie: cookie,
      },
      body: JSON.stringify({ problemId, language, code }),
    });

    const subData = (await subRes.json()) as any;
    if (!subRes.ok) {
      throw new Error(`Submission creation failed: ${JSON.stringify(subData)}`);
    }

    const subId = subData.data.id;
    console.log(`   Submission ID: ${subId}, Initial verdict: ${subData.data.verdict}`);

    // Poll until verdict is finalized
    let finalVerdict = subData.data.verdict;
    let pollAttempts = 0;
    let detailData: any = null;

    while (["queued", "running", "pending"].includes(finalVerdict) && pollAttempts < 30) {
      await new Promise((r) => setTimeout(r, 600));
      pollAttempts++;
      const checkRes = await fetch(`${API_BASE}/submissions/${subId}`, {
        headers: {
          Authorization: `Bearer ${token}`,
          Cookie: cookie,
        },
      });
      detailData = (await checkRes.json()) as any;
      finalVerdict = detailData.data.verdict;
      process.stdout.write(`   Polling attempt ${pollAttempts}: ${finalVerdict}...\r`);
    }

    console.log(`\n   Final Verdict: ${finalVerdict} (Expected: ${expectedVerdict})`);
    console.log(`   Passed test cases: ${detailData?.data?.passedTestCases}/${detailData?.data?.totalTestCases}`);

    // Verify secret test cases do not leak outputs
    const testCaseResults = detailData?.data?.testCaseResults || [];
    for (const tc of testCaseResults) {
      if (!tc.isSample) {
        if (tc.actualOutput !== undefined || tc.expectedOutput !== undefined) {
          throw new Error(`SECURITY DEFECT: Secret test case output leaked for submission ${subId}!`);
        }
      }
    }

    if (finalVerdict !== expectedVerdict) {
      throw new Error(`Verdict mismatch for ${label}! Got ${finalVerdict}, expected ${expectedVerdict}. Details: ${JSON.stringify(detailData)}`);
    }
    console.log(`   [PASSED] ${label} successfully evaluated to ${finalVerdict}!`);
    return subId;
  }

  // 4.1 Python Accepted
  const pyAcCode = `
import sys
lines = sys.stdin.read().strip().split('\\n')
nums = list(map(int, lines[0].split()))
target = int(lines[1])
lookup = {}
for i, n in enumerate(nums):
    diff = target - n
    if diff in lookup:
        print(f"{lookup[diff]} {i}")
        break
    lookup[n] = i
`;
  const pythonSubId = await submitAndWait("Python 3 Correct Solution", "python", pyAcCode, "accepted");

  // 4.2 Python Wrong Answer
  const pyWaCode = `
import sys
print("0 0")
`;
  await submitAndWait("Python 3 Wrong Answer", "python", pyWaCode, "wrong_answer");

  // 4.3 Python Compilation / Syntax Error
  const pyCeCode = `
def broken(
`;
  await submitAndWait("Python 3 Syntax Error", "python", pyCeCode, "compilation_error");

  // 4.4 Python Runtime Error
  const pyReCode = `
x = 1 / 0
`;
  await submitAndWait("Python 3 Runtime Error", "python", pyReCode, "runtime_error");

  // 4.4.1 C++ Submission rejection when g++ toolchain is unavailable on host
  console.log("\n4.4.1 Testing C++ submission rejection (g++ absent on host)...");
  const cppSubRes = await fetch(`${API_BASE}/submissions`, {
    method: "POST",
    headers: {
      ...DEFAULT_HEADERS,
      Authorization: `Bearer ${token}`,
      Cookie: cookie,
    },
    body: JSON.stringify({ problemId, language: "cpp", code: "int main() { return 0; }" }),
  });
  const cppSubData = (await cppSubRes.json()) as any;
  const errMsg = cppSubData.error?.message || cppSubData.message || "";
  if (cppSubRes.status === 400 && errMsg.includes("C++ compiler toolchain (g++) is not installed")) {
    console.log("   [PASSED] C++ submission cleanly rejected with 400 Bad Request when toolchain is absent.");
  } else {
    throw new Error(`Expected 400 Bad Request for C++ submission, got: ${cppSubRes.status} ${JSON.stringify(cppSubData)}`);
  }

  // 4.5 Python Time Limit Exceeded
  const pyTleCode = `
import time
while True:
    time.sleep(0.1)
`;
  await submitAndWait("Python 3 Infinite Loop (TLE)", "python", pyTleCode, "time_limit_exceeded");

  // 4.6 JavaScript Accepted
  const jsAcCode = `
const fs = require('fs');
const input = fs.readFileSync(0, 'utf-8').trim().split('\\n');
const nums = input[0].trim().split(/\\s+/).map(Number);
const target = Number(input[1]);
const map = new Map();
for (let i = 0; i < nums.length; i++) {
  const diff = target - nums[i];
  if (map.has(diff)) {
    console.log(\`\${map.get(diff)} \${i}\`);
    break;
  }
  map.set(nums[i], i);
}
`;
  await submitAndWait("Node.js JavaScript Correct Solution", "javascript", jsAcCode, "accepted");

  // 4.7 TypeScript Accepted
  const tsAcCode = `
import * as fs from 'fs';
const input: string[] = fs.readFileSync(0, 'utf-8').trim().split('\\n');
const nums: number[] = input[0].trim().split(/\\s+/).map(Number);
const target: number = Number(input[1]);
const map: Map<number, number> = new Map();
for (let i = 0; i < nums.length; i++) {
  const diff = target - nums[i];
  if (map.has(diff)) {
    console.log(\`\${map.get(diff)} \${i}\`);
    break;
  }
  map.set(nums[i], i);
}
`;
  await submitAndWait("TypeScript Correct Solution", "typescript", tsAcCode, "accepted");

  // 4.8 Java Accepted
  const javaAcCode = `
import java.util.*;

public class Solution {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        if (!sc.hasNextLine()) return;
        String line1 = sc.nextLine().trim();
        if (!sc.hasNextInt()) return;
        int target = sc.nextInt();
        String[] parts = line1.split("\\\\s+");
        int[] nums = new int[parts.length];
        for (int i = 0; i < parts.length; i++) nums[i] = Integer.parseInt(parts[i]);
        Map<Integer, Integer> map = new HashMap<>();
        for (int i = 0; i < nums.length; i++) {
            int diff = target - nums[i];
            if (map.containsKey(diff)) {
                System.out.println(map.get(diff) + " " + i);
                return;
            }
            map.put(nums[i], i);
        }
    }
}
`;
  await submitAndWait("Java 25 Correct Solution", "java", javaAcCode, "accepted");

  // 5. Test Submission Privacy & Isolation
  console.log("\n5. Testing Submission Privacy & Access Control...");
  // Register Player 2
  const p2Email = `player2_${Date.now()}@example.com`;
  const p2Res = await fetch(`${API_BASE}/auth/register`, {
    method: "POST",
    headers: DEFAULT_HEADERS,
    body: JSON.stringify({
      username: `p2_${Date.now()}`,
      email: p2Email,
      password: "Password123!",
    }),
  });
  const p2LoginRes = await fetch(`${API_BASE}/auth/login`, {
    method: "POST",
    headers: DEFAULT_HEADERS,
    body: JSON.stringify({
      login: p2Email,
      password: "Password123!",
    }),
  });
  const p2Cookie = p2LoginRes.headers.get("set-cookie") || "";

  // Try to access Player 1's submission using Player 2 session (must be 403 Forbidden)
  const p2AccessRes = await fetch(`${API_BASE}/submissions/${pythonSubId}`, {
    headers: { Cookie: p2Cookie },
  });

  console.log(`   Player 2 accessing Player 1 submission status: ${p2AccessRes.status}`);
  if (p2AccessRes.status !== 403) {
    throw new Error(`SECURITY DEFECT: Expected 403 Forbidden for cross-player submission access, got: ${p2AccessRes.status}`);
  }
  console.log("   [PASSED] Cross-player submission access strictly forbidden (403 Forbidden).");

  // Try to access submission with no authentication (must be 401 Unauthorized)
  const unauthAccessRes = await fetch(`${API_BASE}/submissions/${pythonSubId}`);
  console.log(`   Unauthenticated access status: ${unauthAccessRes.status}`);
  if (unauthAccessRes.status !== 401) {
    throw new Error(`SECURITY DEFECT: Expected 401 Unauthorized for unauthenticated submission access, got: ${unauthAccessRes.status}`);
  }
  console.log("   [PASSED] Unauthenticated submission access strictly rejected (401 Unauthorized).");

  // 6. Test Stats and Recent submissions
  console.log("\n6. Testing Player Stats & Recent Submissions APIs...");
  const statsRes = await fetch(`${API_BASE}/submissions/user/stats`, {
    headers: { Cookie: cookie },
  });
  const statsData = (await statsRes.json()) as any;
  console.log(`   Stats: Total=${statsData.data?.totalSubmissions}, Accepted=${statsData.data?.acceptedSubmissions}, SolvedProblems=${statsData.data?.solvedProblemsCount}`);
  if (statsData.data?.acceptedSubmissions < 1 || statsData.data?.solvedProblemsCount < 1) {
    throw new Error(`Stats did not aggregate accepted submissions! Data: ${JSON.stringify(statsData)}`);
  }
  console.log("   [PASSED] User stats accurately reflect judged submissions.");

  // Test recent submissions
  const recentRes = await fetch(`${API_BASE}/submissions/user/recent`, {
    headers: { Cookie: cookie },
  });
  const recentData = (await recentRes.json()) as any;
  console.log(`   Recent submissions count: ${recentData.data?.length}`);
  if (!Array.isArray(recentData.data) || recentData.data.length < 1) {
    throw new Error(`Recent submissions endpoint failed: ${JSON.stringify(recentData)}`);
  }
  console.log("   [PASSED] Recent user submissions returned verified persisted records.");

  console.log("\n=== ALL REAL JUDGE TESTS AND PRIVACY CHECKS PASSED SUCCESSFULLY! ===");
}

run().catch((err) => {
  console.error("\nTEST FAILED:", err);
  process.exit(1);
});
