const API_BASE = "http://localhost:5000/api";

const DEFAULT_HEADERS = {
  "Content-Type": "application/json",
  "X-SkillHill-Client": "1",
  "Origin": "http://localhost:3000",
};

async function run() {
  console.log("=== STARTING CONTEST & STANDINGS WORKFLOW VERIFICATION ===");

  // 1. Register and log in a fresh player
  const playerEmail = `contest_player_${Date.now()}@example.com`;
  const playerPassword = "Password123!";
  const regRes = await fetch(`${API_BASE}/auth/register`, {
    method: "POST",
    headers: DEFAULT_HEADERS,
    body: JSON.stringify({
      username: `cplayer_${Date.now()}`,
      email: playerEmail,
      password: playerPassword,
    }),
  });
  if (!regRes.ok) throw new Error("Player registration failed");

  const loginRes = await fetch(`${API_BASE}/auth/login`, {
    method: "POST",
    headers: DEFAULT_HEADERS,
    body: JSON.stringify({
      login: playerEmail,
      password: playerPassword,
    }),
  });
  if (!loginRes.ok) throw new Error("Player login failed");
  const cookie = loginRes.headers.get("set-cookie") || "";

  // 2. Discover available contests
  console.log("\n1. Discovering available contests (/api/contests)...");
  const contestsRes = await fetch(`${API_BASE}/contests`);
  const contestsData = (await contestsRes.json()) as any;
  console.log(`   Found ${contestsData.data?.length} contests`);
  if (!Array.isArray(contestsData.data) || contestsData.data.length === 0) {
    throw new Error("No contests available");
  }

  const liveContest = contestsData.data.find((c: any) => c.status === "live") || contestsData.data[0];
  const upcomingContest = contestsData.data.find((c: any) => c.status === "upcoming" || c.status === "registration_open") || contestsData.data[0];
  console.log(`   Selected upcoming contest for registration: ${upcomingContest.title} (ID: ${upcomingContest.id})`);
  console.log(`   Selected live contest: ${liveContest.title} (ID: ${liveContest.id})`);

  // 3. Register for upcoming contest
  console.log(`\n2. Registering player for contest: ${upcomingContest.title}...`);
  const regContestRes = await fetch(`${API_BASE}/contests/${upcomingContest.id}/register`, {
    method: "POST",
    headers: {
      ...DEFAULT_HEADERS,
      Cookie: cookie,
    },
  });
  const regContestData = (await regContestRes.json()) as any;
  console.log(`   Registration response status: ${regContestRes.status}, Message: ${regContestData.message || JSON.stringify(regContestData)}`);
  if (!regContestRes.ok && regContestData.message !== "Already registered for this contest") {
    throw new Error(`Contest registration failed: ${JSON.stringify(regContestData)}`);
  }
  console.log("   [PASSED] Contest registration successful.");

  // 4. View contest details and problems
  console.log(`\n3. Fetching contest details and problems (/api/contests/${liveContest.id})...`);
  const contestDetailRes = await fetch(`${API_BASE}/contests/${liveContest.id}`, {
    headers: { Cookie: cookie },
  });
  const contestDetailData = (await contestDetailRes.json()) as any;
  console.log(`   Contest Title: ${contestDetailData.data?.title}, Problems count: ${contestDetailData.data?.problemIds?.length ?? contestDetailData.data?.problems?.length ?? 0}`);
  if (!contestDetailRes.ok) {
    throw new Error(`Failed to fetch contest details: ${JSON.stringify(contestDetailData)}`);
  }
  console.log("   [PASSED] Contest details retrieved.");

  // 5. View contest standings / leaderboard
  console.log(`\n4. Fetching contest leaderboard (/api/contests/${liveContest.id}/leaderboard)...`);
  const lbRes = await fetch(`${API_BASE}/contests/${liveContest.id}/leaderboard`);
  const lbData = (await lbRes.json()) as any;
  console.log(`   Leaderboard entries: ${lbData.data?.standings?.length ?? lbData.data?.length ?? 0}`);
  if (!lbRes.ok) {
    throw new Error(`Failed to fetch contest leaderboard: ${JSON.stringify(lbData)}`);
  }
  console.log("   [PASSED] Contest leaderboard retrieved.");

  // 5. View recent winners feed (/api/prizes/recent)
  console.log("\n5. Fetching recent winners marquee (/api/prizes/recent)...");
  const prizesRes = await fetch(`${API_BASE}/prizes/recent`);
  const prizesData = (await prizesRes.json()) as any;
  console.log(`   Recent winners count: ${prizesData.data?.length ?? 0}`);
  if (!prizesRes.ok || !Array.isArray(prizesData.data)) {
    throw new Error(`Failed to fetch recent prizes: ${JSON.stringify(prizesData)}`);
  }
  console.log("   [PASSED] Recent winners marquee verified.");

  console.log("\n=== ALL CONTEST WORKFLOW CHECKS PASSED SUCCESSFULLY! ===");
}

run().catch((err) => {
  console.error("\nTEST FAILED:", err);
  process.exit(1);
});
