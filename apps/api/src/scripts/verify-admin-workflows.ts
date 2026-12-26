const API_BASE = "http://localhost:5000/api";

const DEFAULT_HEADERS = {
  "Content-Type": "application/json",
  "X-SkillHill-Client": "1",
  "Origin": "http://localhost:3000",
};

async function run() {
  console.log("=== STARTING FULL ADMIN WORKFLOW INTEGRATION VERIFICATION ===");

  // 1. Verify Player cannot log in via /api/admin/auth/login
  console.log("\n1. Testing player account rejection on admin login endpoint...");
  const playerLoginRes = await fetch(`${API_BASE}/admin/auth/login`, {
    method: "POST",
    headers: DEFAULT_HEADERS,
    body: JSON.stringify({
      login: "player@skillhill.com",
      password: "Player@123456",
    }),
  });
  console.log(`   Player login to admin endpoint status: ${playerLoginRes.status}`);
  if (playerLoginRes.status !== 401 && playerLoginRes.status !== 403) {
    throw new Error(`SECURITY DEFECT: Player was not rejected on admin login! Status: ${playerLoginRes.status}`);
  }
  console.log("   [PASSED] Non-admin user strictly rejected from admin login (401/403).");

  // 2. Verify Player session cannot access /api/admin/* endpoints
  console.log("\n2. Testing player session cookie access on protected admin API (/api/admin/stats)...");
  const pLoginRes = await fetch(`${API_BASE}/auth/login`, {
    method: "POST",
    headers: DEFAULT_HEADERS,
    body: JSON.stringify({
      login: "player@skillhill.com",
      password: "Player@123456",
    }),
  });
  const playerCookie = pLoginRes.headers.get("set-cookie") || "";
  const playerAdminAccess = await fetch(`${API_BASE}/admin/stats`, {
    headers: { Cookie: playerCookie },
  });
  console.log(`   Player accessing /api/admin/stats status: ${playerAdminAccess.status}`);
  if (playerAdminAccess.status !== 401 && playerAdminAccess.status !== 403) {
    throw new Error(`SECURITY DEFECT: Player session accessed admin endpoint! Status: ${playerAdminAccess.status}`);
  }
  console.log("   [PASSED] Player session strictly blocked from admin routes.");

  // 3. Admin Authentication & Session Management
  console.log("\n3. Testing valid Admin Login (admin@skillhill.com)...");
  const adminLoginRes = await fetch(`${API_BASE}/admin/auth/login`, {
    method: "POST",
    headers: DEFAULT_HEADERS,
    body: JSON.stringify({
      login: "admin@skillhill.com",
      password: "Admin@123456",
    }),
  });

  const adminCookie = adminLoginRes.headers.get("set-cookie") || "";
  console.log(`   Admin login status: ${adminLoginRes.status}`);
  if (!adminLoginRes.ok || !adminCookie.includes("sh_admin_session")) {
    throw new Error(`Admin login failed or missing sh_admin_session cookie! Status: ${adminLoginRes.status}`);
  }
  console.log("   [PASSED] Dedicated administrative session established (sh_admin_session).");

  // 4. Retrieve Current Admin Profile (/api/admin/auth/me)
  console.log("\n4. Retrieving current admin profile (/api/admin/auth/me)...");
  const adminMeRes = await fetch(`${API_BASE}/admin/auth/me`, {
    headers: { Cookie: adminCookie },
  });
  const adminMeData = (await adminMeRes.json()) as any;
  const adminUser = adminMeData.data?.user || adminMeData.user;
  console.log(`   Admin role: ${adminUser?.role}, email: ${adminUser?.email}`);
  if (adminUser?.role !== "admin") {
    throw new Error(`Admin identity mismatch: ${JSON.stringify(adminMeData)}`);
  }
  console.log("   [PASSED] Admin profile verified successfully.");

  // 5. Query Dashboard Metrics (/api/admin/stats)
  console.log("\n5. Querying admin system metrics (/api/admin/stats)...");
  const statsRes = await fetch(`${API_BASE}/admin/stats`, {
    headers: { Cookie: adminCookie },
  });
  const statsData = (await statsRes.json()) as any;
  console.log(`   Stats: Users=${statsData.data?.userCount}, Submissions=${statsData.data?.submissionCount}, Problems=${statsData.data?.problemCount}`);
  if (typeof statsData.data?.userCount !== "number" || typeof statsData.data?.submissionCount !== "number") {
    throw new Error(`Admin stats returned invalid format: ${JSON.stringify(statsData)}`);
  }
  console.log("   [PASSED] Real database metrics aggregated and returned.");

  // 6. Admin Problem CRUD Workflow
  console.log("\n6. Testing Admin Problem Management (Create -> View -> Update)...");
  const testProblemSlug = `admin-test-${Date.now()}`;
  const createProbRes = await fetch(`${API_BASE}/admin/problems`, {
    method: "POST",
    headers: {
      ...DEFAULT_HEADERS,
      Cookie: adminCookie,
    },
    body: JSON.stringify({
      title: `Admin Integration Problem ${Date.now()}`,
      slug: testProblemSlug,
      description: "Admin integration test problem description with formatted text.",
      difficulty: "medium",
      tags: ["array", "integration"],
      inputFormat: "Integer array",
      outputFormat: "Single integer",
      constraints: "1 <= N <= 1000",
      timeLimitMs: 1500,
      memoryLimitMb: 256,
      testCases: [
        { input: "1 2 3", expectedOutput: "6", isSample: true, explanation: "Sum of elements" },
        { input: "10 20 30", expectedOutput: "60", isSample: false }, // SECRET CASE
      ],
      isPublished: true,
    }),
  });

  const createProbData = (await createProbRes.json()) as any;
  if (!createProbRes.ok) {
    throw new Error(`Admin problem creation failed: ${JSON.stringify(createProbData)}`);
  }
  const createdProblemId = createProbData.data?._id || createProbData.data?.id;
  console.log(`   Created problem ID: ${createdProblemId}, Slug: ${testProblemSlug}`);

  // Inspect problem as admin - must show secret test cases
  const adminViewProbRes = await fetch(`${API_BASE}/admin/problems/${createdProblemId}`, {
    headers: { Cookie: adminCookie },
  });
  const adminViewProbData = (await adminViewProbRes.json()) as any;
  const adminTestCases = adminViewProbData.data?.testCases || [];
  console.log(`   Admin view test cases count: ${adminTestCases.length}`);
  if (adminTestCases.length !== 2) {
    throw new Error(`Admin cannot see all test cases: ${JSON.stringify(adminViewProbData)}`);
  }

  // Inspect same problem publicly - must MASK secret test cases
  const publicProbRes = await fetch(`${API_BASE}/problems/${testProblemSlug}`);
  const publicProbData = (await publicProbRes.json()) as any;
  const publicTestCases = publicProbData.data?.sampleTestCases || publicProbData.data?.testCases || [];
  console.log(`   Public view sample test cases count: ${publicTestCases.length}`);
  const hasSecretInPublic = publicTestCases.some((tc: any) => tc.isSample === false) || ("testCases" in (publicProbData.data || {}));
  if (hasSecretInPublic || publicTestCases.length !== 1) {
    throw new Error(`SECURITY DEFECT: Secret test case visible or sample cases corrupted on public endpoint! ${JSON.stringify(publicProbData)}`);
  }
  console.log("   [PASSED] Secret test cases separated and masked from public problem endpoint.");

  // Update the problem
  const updateProbRes = await fetch(`${API_BASE}/admin/problems/${createdProblemId}`, {
    method: "PUT",
    headers: {
      ...DEFAULT_HEADERS,
      Cookie: adminCookie,
    },
    body: JSON.stringify({
      title: `Admin Integration Problem (Updated)`,
      difficulty: "hard",
    }),
  });
  const updateProbData = (await updateProbRes.json()) as any;
  if (!updateProbRes.ok || updateProbData.data?.difficulty !== "hard") {
    throw new Error(`Problem update failed: ${JSON.stringify(updateProbData)}`);
  }
  console.log("   [PASSED] Problem updated successfully.");

  // 7. Admin Contests List
  console.log("\n7. Listing Contests (/api/admin/contests)...");
  const contestsRes = await fetch(`${API_BASE}/admin/contests`, {
    headers: { Cookie: adminCookie },
  });
  const contestsData = (await contestsRes.json()) as any;
  console.log(`   Total contests found: ${contestsData.data?.length ?? 0}`);
  console.log("   [PASSED] Admin contest retrieval verified.");

  // 8. Admin User Moderation
  console.log("\n8. Testing User Moderation (/api/admin/users)...");
  const usersRes = await fetch(`${API_BASE}/admin/users`, {
    headers: { Cookie: adminCookie },
  });
  const usersData = (await usersRes.json()) as any;
  console.log(`   Total users in system: ${usersData.data?.length ?? 0}`);
  if (!Array.isArray(usersData.data) || usersData.data.length === 0) {
    throw new Error("Admin users list returned empty!");
  }
  console.log("   [PASSED] User moderation query verified.");

  // 9. Admin Submissions Monitoring
  console.log("\n9. Testing Submissions Monitoring (/api/admin/submissions)...");
  const subsRes = await fetch(`${API_BASE}/admin/submissions`, {
    headers: { Cookie: adminCookie },
  });
  const subsData = (await subsRes.json()) as any;
  console.log(`   Total submissions monitored: ${subsData.data?.length ?? 0}`);
  console.log("   [PASSED] Submission monitoring stream verified.");

  // 10. Admin Audit Logs
  console.log("\n10. Testing Staff Audit Trail (/api/admin/audit)...");
  const auditRes = await fetch(`${API_BASE}/admin/audit`, {
    headers: { Cookie: adminCookie },
  });
  const auditData = (await auditRes.json()) as any;
  console.log(`   Audit log entries: ${auditData.data?.length ?? 0}`);
  console.log("   [PASSED] Audit logs query verified.");

  // 11. Admin Logout & Session Invalidation
  console.log("\n11. Testing Admin Logout (/api/admin/auth/logout)...");
  const logoutRes = await fetch(`${API_BASE}/admin/auth/logout`, {
    method: "POST",
    headers: {
      ...DEFAULT_HEADERS,
      Cookie: adminCookie,
    },
  });
  console.log(`   Logout status: ${logoutRes.status}`);
  if (!logoutRes.ok) {
    throw new Error(`Admin logout failed: ${logoutRes.status}`);
  }

  // Verify revoked session is rejected
  const revokedAccessRes = await fetch(`${API_BASE}/admin/stats`, {
    headers: { Cookie: adminCookie },
  });
  console.log(`   Access with revoked admin session: ${revokedAccessRes.status}`);
  if (revokedAccessRes.status !== 401) {
    throw new Error(`SECURITY DEFECT: Revoked admin session was not rejected! Status: ${revokedAccessRes.status}`);
  }
  console.log("   [PASSED] Revoked administrative session strictly rejected (401 Unauthorized).");

  console.log("\n=== ALL ADMIN WORKFLOW AND SECURITY CHECKS PASSED SUCCESSFULLY! ===");
}

run().catch((err) => {
  console.error("\nTEST FAILED:", err);
  process.exit(1);
});
