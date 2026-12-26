import bcrypt from "bcryptjs";
import { connectMongo, disconnectMongo } from "../config/database.js";
import { User } from "../modules/auth/models/user.model.js";
import { Problem } from "../modules/problems/models/problem.model.js";
import { Contest } from "../modules/contests/models/contest.model.js";
import { Submission } from "../modules/submissions/models/submission.model.js";
import { StudyPlan } from "../modules/study-plans/models/study-plan.model.js";
import { RatingEvent } from "../modules/rating/models/rating-event.model.js";
import { getDivisionFromRating } from "@skillhill/contracts";
import { logger } from "../infrastructure/logger.js";

export async function seedPlatform(): Promise<void> {
  await connectMongo();
  logger.info("Seeding SkillHill platform database...");

  // 1. Seed Staff Administrator
  if (process.env.NODE_ENV === "production") {
    logger.warn(
      "Production environment detected: Default user seeding is disabled. Administrators must be provisioned via 'npm run admin:provision'."
    );
  } else {
    const adminPassword = process.env.ADMIN_SEED_PASSWORD || "Admin@123456";
    const adminPasswordHash = await bcrypt.hash(adminPassword, 12);
    let admin = await User.findOne({ email: "admin@skillhill.com" });
    if (!admin) {
      admin = await User.create({
        firstName: "SkillHill",
        lastName: "Staff",
        username: "admin_master",
        email: "admin@skillhill.com",
        password: adminPasswordHash,
        role: "admin",
        accountStatus: "active",
        authProvider: "email",
        isEmailVerified: true,
        kycStatus: "verified",
      });
      logger.info({ email: "admin@skillhill.com" }, "Development admin account initialized");
    }
  }

  // 2. Seed Test Players
  let player: any = null;
  let opponent: any = null;
  if (process.env.NODE_ENV !== "production") {
    const playerPassword = process.env.PLAYER_SEED_PASSWORD || "Player@123456";
    const playerPasswordHash = await bcrypt.hash(playerPassword, 12);
    player = await User.findOne({ email: "player@skillhill.com" });
    if (!player) {
      player = await User.create({
        firstName: "Rohan",
        lastName: "Sharma",
        username: "rohan_codes",
        email: "player@skillhill.com",
        password: playerPasswordHash,
        role: "user",
        accountStatus: "active",
        authProvider: "email",
        isEmailVerified: true,
        kycStatus: "verified",
        competitiveRating: 1245,
        highestRating: 1245,
        division: "Intermediate",
        ratedContestCount: 1,
      });
      logger.info({ email: "player@skillhill.com" }, "Development player account initialized");
    }

    opponent = await User.findOne({ email: "alex@skillhill.com" });
    if (!opponent) {
      opponent = await User.create({
        firstName: "Alex",
        lastName: "Vance",
        username: "alex_coder",
        email: "alex@skillhill.com",
        password: playerPasswordHash,
        role: "user",
        accountStatus: "active",
        authProvider: "email",
        isEmailVerified: true,
        kycStatus: "verified",
        competitiveRating: 1315,
        highestRating: 1315,
        division: "Intermediate",
        ratedContestCount: 1,
      });
      logger.info({ email: "alex@skillhill.com" }, "Development opponent player account initialized");
    }
  }

  // 3. Seed Practice Problems
  const problem1 = await Problem.findOneAndUpdate(
    { slug: "two-sum" },
    {
      title: "Two Sum",
      slug: "two-sum",
      description:
        "Given an array of integers `nums` and an integer `target`, return indices of the two numbers such that they add up to `target`.\n\nYou may assume that each input would have exactly one solution, and you may not use the same element twice.\n\n### Input Format\n- First line: space-separated integers representing `nums`\n- Second line: single integer `target`\n\n### Output Format\n- Return the 0-based indices separated by space, in ascending order.",
      difficulty: "easy",
      tags: ["array", "hash-table"],
      inputFormat: "nums space-separated on line 1, target on line 2",
      outputFormat: "Two space-separated indices",
      constraints: "2 <= nums.length <= 10^4\n-10^9 <= nums[i] <= 10^9\nOnly one valid answer exists.",
      timeLimitMs: 2000,
      memoryLimitMb: 256,
      testCases: [
        {
          input: "2 7 11 15\n9",
          expectedOutput: "0 1",
          isSample: true,
          explanation: "Because nums[0] + nums[1] == 9, we return 0 1.",
        },
        {
          input: "3 2 4\n6",
          expectedOutput: "1 2",
          isSample: true,
          explanation: "Because nums[1] + nums[2] == 6, we return 1 2.",
        },
        {
          input: "3 3\n6",
          expectedOutput: "0 1",
          isSample: false,
        },
        {
          input: "1 5 8 12 14\n20",
          expectedOutput: "2 3",
          isSample: false,
        },
      ],
      starterTemplates: {
        python: `import sys\n\ndef solve():\n    lines = sys.stdin.read().strip().split('\\n')\n    if len(lines) < 2: return\n    nums = [int(x) for x in lines[0].split()]\n    target = int(lines[1])\n    seen = {}\n    for i, num in enumerate(nums):\n        comp = target - num\n        if comp in seen:\n            print(f"{seen[comp]} {i}")\n            return\n        seen[num] = i\n\nif __name__ == '__main__':\n    solve()\n`,
        javascript: `const fs = require('fs');\nfunction solve() {\n    const input = fs.readFileSync(0, 'utf-8').trim().split('\\n');\n    if (input.length < 2) return;\n    const nums = input[0].trim().split(/\\s+/).map(Number);\n    const target = Number(input[1]);\n    const map = new Map();\n    for (let i = 0; i < nums.length; i++) {\n        const comp = target - nums[i];\n        if (map.has(comp)) {\n            console.log(map.get(comp) + " " + i);\n            return;\n        }\n        map.set(nums[i], i);\n    }\n}\nsolve();\n`,
      },
      solvedCount: 142,
      submissionCount: 310,
      isPublished: true,
    },
    { upsert: true, new: true }
  );

  const problem2 = await Problem.findOneAndUpdate(
    { slug: "valid-parentheses" },
    {
      title: "Valid Parentheses",
      slug: "valid-parentheses",
      description:
        "Given a string `s` containing just the characters `'('`, `')'`, `'{'`, `'}'`, `'['` and `']'`, determine if the input string is valid.\n\nAn input string is valid if:\n1. Open brackets must be closed by the same type of brackets.\n2. Open brackets must be closed in the correct order.\n3. Every close bracket has a corresponding open bracket of the same type.\n\n### Input Format\nA single string `s`.\n\n### Output Format\nPrint `true` if valid, otherwise `false`.",
      difficulty: "easy",
      tags: ["string", "stack"],
      inputFormat: "Single line string s",
      outputFormat: "true or false",
      constraints: "1 <= s.length <= 10^4",
      timeLimitMs: 2000,
      memoryLimitMb: 256,
      testCases: [
        { input: "()", expectedOutput: "true", isSample: true, explanation: "Simple matching parentheses." },
        { input: "()[]{}", expectedOutput: "true", isSample: true },
        { input: "(]", expectedOutput: "false", isSample: true },
        { input: "([)]", expectedOutput: "false", isSample: false },
        { input: "{[]}", expectedOutput: "true", isSample: false },
      ],
      starterTemplates: {
        python: `import sys\ndef isValid(s):\n    stack = []\n    pairs = {')': '(', '}': '{', ']': '['}\n    for char in s:\n        if char in pairs:\n            if not stack or stack[-1] != pairs[char]: return False\n            stack.pop()\n        else:\n            stack.append(char)\n    return len(stack) == 0\nif __name__ == '__main__':\n    s = sys.stdin.read().strip()\n    print("true" if isValid(s) else "false")\n`,
      },
      solvedCount: 98,
      submissionCount: 220,
      isPublished: true,
    },
    { upsert: true, new: true }
  );

  const problem3 = await Problem.findOneAndUpdate(
    { slug: "binary-search" },
    {
      title: "Binary Search",
      slug: "binary-search",
      description:
        "Given an array of integers `nums` which is sorted in ascending order, and an integer `target`, write a function to search `target` in `nums`. If `target` exists, return its index. Otherwise, return `-1`.\n\nYou must write an algorithm with `O(log n)` runtime complexity.\n\n### Input Format\n- First line: space-separated sorted integers `nums`\n- Second line: integer `target`\n\n### Output Format\nSingle integer index or `-1`.",
      difficulty: "easy",
      tags: ["array", "binary-search"],
      inputFormat: "nums on line 1, target on line 2",
      outputFormat: "Index or -1",
      constraints: "1 <= nums.length <= 10^4\n-10^4 < nums[i], target < 10^4\nAll integers in nums are unique and sorted.",
      timeLimitMs: 2000,
      memoryLimitMb: 256,
      testCases: [
        { input: "-1 0 3 5 9 12\n9", expectedOutput: "4", isSample: true },
        { input: "-1 0 3 5 9 12\n2", expectedOutput: "-1", isSample: true },
        { input: "5\n5", expectedOutput: "0", isSample: false },
      ],
      starterTemplates: {
        python: `import sys\ndef search():\n    lines = sys.stdin.read().strip().split('\\n')\n    if len(lines) < 2: return\n    nums = [int(x) for x in lines[0].split()]\n    target = int(lines[1])\n    l, r = 0, len(nums) - 1\n    while l <= r:\n        mid = (l + r) // 2\n        if nums[mid] == target:\n            print(mid)\n            return\n        elif nums[mid] < target:\n            l = mid + 1\n        else:\n            r = mid - 1\n    print("-1")\nif __name__ == '__main__':\n    search()\n`,
      },
      solvedCount: 85,
      submissionCount: 160,
      isPublished: true,
    },
    { upsert: true, new: true }
  );

  const problem4 = await Problem.findOneAndUpdate(
    { slug: "maximum-subarray" },
    {
      title: "Maximum Subarray",
      slug: "maximum-subarray",
      description:
        "Given an integer array `nums`, find the subarray with the largest sum, and return its sum.\n\n### Input Format\nSpace-separated integers `nums` on a single line.\n\n### Output Format\nA single integer representing the maximum subarray sum.",
      difficulty: "medium",
      tags: ["array", "dynamic-programming"],
      inputFormat: "Space-separated integers",
      outputFormat: "Single integer sum",
      constraints: "1 <= nums.length <= 10^5\n-10^4 <= nums[i] <= 10^4",
      timeLimitMs: 2000,
      memoryLimitMb: 256,
      testCases: [
        { input: "-2 1 -3 4 -1 2 1 -5 4", expectedOutput: "6", isSample: true, explanation: "The subarray [4,-1,2,1] has the largest sum 6." },
        { input: "1", expectedOutput: "1", isSample: true },
        { input: "5 4 -1 7 8", expectedOutput: "23", isSample: false },
      ],
      starterTemplates: {
        python: `import sys\ndef maxSubArray():\n    nums = [int(x) for x in sys.stdin.read().strip().split()]\n    if not nums: return\n    max_sum = cur_sum = nums[0]\n    for x in nums[1:]:\n        cur_sum = max(x, cur_sum + x)\n        max_sum = max(max_sum, cur_sum)\n    print(max_sum)\nif __name__ == '__main__':\n    maxSubArray()\n`,
      },
      solvedCount: 65,
      submissionCount: 140,
      isPublished: true,
    },
    { upsert: true, new: true }
  );

  // 4. Seed Study Plans with real problem references
  await StudyPlan.findOneAndUpdate(
    { slug: "dsa-foundations" },
    {
      title: "DSA Foundations",
      slug: "dsa-foundations",
      description:
        "Master the absolute core algorithms and data structures needed for competitive programming: arrays, hash tables, stacks, and binary search.",
      difficulty: "beginner",
      estimatedDuration: "2 Weeks",
      topics: ["Arrays", "Hashing", "Stacks", "Binary Search"],
      sections: [
        {
          title: "Arrays & Hash Tables",
          description: "Learn constant-time lookups, complementary search patterns, and linear scans.",
          order: 0,
          problemIds: [problem1._id],
        },
        {
          title: "Linear Data Structures & Stacks",
          description: "Understand LIFO semantics, bracket validation, and monotonic patterns.",
          order: 1,
          problemIds: [problem2._id],
        },
        {
          title: "Divide & Conquer Search",
          description: "Halve your search space with classic logarithmic binary search on sorted ranges.",
          order: 2,
          problemIds: [problem3._id],
        },
      ],
      dailyGoalCount: 1,
      isPublished: true,
      version: 1,
    },
    { upsert: true, new: true }
  );

  await StudyPlan.findOneAndUpdate(
    { slug: "dynamic-programming-fundamentals" },
    {
      title: "Dynamic Programming Fundamentals",
      slug: "dynamic-programming-fundamentals",
      description:
        "Demystify state spaces, optimal substructure, Kadane's algorithm, and memoization techniques.",
      difficulty: "intermediate",
      estimatedDuration: "3 Weeks",
      topics: ["Dynamic Programming", "Kadane's Algorithm", "Optimization"],
      sections: [
        {
          title: "Linear DP & Prefix Optimization",
          description: "Subarray optimization, contiguous boundaries, and Kadane's algorithm.",
          order: 0,
          problemIds: [problem4._id],
        },
      ],
      dailyGoalCount: 1,
      isPublished: true,
      version: 1,
    },
    { upsert: true, new: true }
  );

  await StudyPlan.findOneAndUpdate(
    { slug: "interview-preparation" },
    {
      title: "Interview Preparation Sprint",
      slug: "interview-preparation",
      description:
        "A rigorous, high-yield compilation of foundational interview patterns spanning search, hashing, stack manipulation, and dynamic programming.",
      difficulty: "intermediate",
      estimatedDuration: "4 Weeks",
      topics: ["Interviews", "Arrays", "Binary Search", "Dynamic Programming"],
      sections: [
        {
          title: "Warmup & Core Lookups",
          description: "Fundamental array and hash table problems.",
          order: 0,
          problemIds: [problem1._id, problem2._id],
        },
        {
          title: "Algorithmic Precision",
          description: "Binary search boundaries and continuous optimization.",
          order: 1,
          problemIds: [problem3._id, problem4._id],
        },
      ],
      dailyGoalCount: 1,
      isPublished: true,
      version: 1,
    },
    { upsert: true, new: true }
  );

  // 5. Seed Past Ended Rated Contest (for Virtual Contests & Upsolving & Rating History)
  const pastStartTime = new Date(Date.now() - 48 * 60 * 60 * 1000); // 2 days ago
  const pastEndTime = new Date(pastStartTime.getTime() + 120 * 60 * 1000);

  const pastContest = await Contest.findOneAndUpdate(
    { slug: "weekly-algorithm-challenge-42" },
    {
      title: "Weekly Algorithm Challenge #42",
      slug: "weekly-algorithm-challenge-42",
      description:
        "Past official competition featuring classic algorithmic challenges. Eligible for realistic virtual timed sessions and post-contest upsolving.",
      rules:
        "1. Strictly no external sharing.\n2. Submissions evaluated automatically.\n3. Ranking determined by problems solved and penalty minutes.",
      status: "ended",
      startTime: pastStartTime,
      endTime: pastEndTime,
      durationMinutes: 120,
      entryFeePaise: 0,
      prizePoolPaise: 0,
      maxParticipants: 500,
      currentParticipants: 2,
      registeredUserIds: [player?._id, opponent?._id].filter(Boolean),
      problemIds: [problem1._id, problem2._id, problem3._id],
      isPublished: true,
      isRated: true,
      isRatingFinalized: true,
      ratingFinalizedAt: pastEndTime,
    },
    { upsert: true, new: true }
  );

  // Seed official submissions in past contest
  if (player && opponent) {
    const sub1 = await Submission.findOneAndUpdate(
      { userId: opponent._id, contestId: pastContest._id, problemId: problem1._id },
      {
        userId: opponent._id,
        problemId: problem1._id,
        contestId: pastContest._id,
        isVirtual: false,
        language: "python",
        code: "# Official accepted solution",
        verdict: "accepted",
        executionTimeMs: 35,
        memoryUsedMb: 18,
        passedTestCases: 4,
        totalTestCases: 4,
        createdAt: new Date(pastStartTime.getTime() + 15 * 60 * 1000),
      },
      { upsert: true, new: true }
    );

    const sub2 = await Submission.findOneAndUpdate(
      { userId: opponent._id, contestId: pastContest._id, problemId: problem2._id },
      {
        userId: opponent._id,
        problemId: problem2._id,
        contestId: pastContest._id,
        isVirtual: false,
        language: "python",
        code: "# Official accepted solution",
        verdict: "accepted",
        executionTimeMs: 28,
        memoryUsedMb: 18,
        passedTestCases: 5,
        totalTestCases: 5,
        createdAt: new Date(pastStartTime.getTime() + 45 * 60 * 1000),
      },
      { upsert: true, new: true }
    );

    const sub3 = await Submission.findOneAndUpdate(
      { userId: player._id, contestId: pastContest._id, problemId: problem1._id },
      {
        userId: player._id,
        problemId: problem1._id,
        contestId: pastContest._id,
        isVirtual: false,
        language: "python",
        code: "# Official accepted solution",
        verdict: "accepted",
        executionTimeMs: 40,
        memoryUsedMb: 18,
        passedTestCases: 4,
        totalTestCases: 4,
        createdAt: new Date(pastStartTime.getTime() + 25 * 60 * 1000),
      },
      { upsert: true, new: true }
    );

    // Seed official RatingEvents for the finalized contest
    await RatingEvent.findOneAndUpdate(
      { userId: opponent._id, contestId: pastContest._id },
      {
        userId: opponent._id,
        contestId: pastContest._id,
        previousRating: 1200,
        newRating: 1315,
        ratingChange: 115,
        rank: 1,
        performanceScore: 1315,
        division: "Intermediate",
        algorithmVersion: 1,
        calculatedAt: pastEndTime,
      },
      { upsert: true, new: true }
    );

    await RatingEvent.findOneAndUpdate(
      { userId: player._id, contestId: pastContest._id },
      {
        userId: player._id,
        contestId: pastContest._id,
        previousRating: 1200,
        newRating: 1245,
        ratingChange: 45,
        rank: 2,
        performanceScore: 1245,
        division: "Intermediate",
        algorithmVersion: 1,
        calculatedAt: pastEndTime,
      },
      { upsert: true, new: true }
    );
  }

  // 6. Seed Current Live Contest
  const now = new Date();
  await Contest.findOneAndUpdate(
    { slug: "weekly-algorithm-challenge-43" },
    {
      title: "Weekly Algorithm Challenge #43",
      slug: "weekly-algorithm-challenge-43",
      description:
        "Compete against top developers in this week's algorithmic sprint. Solve 2 problems in 120 minutes with real-time leaderboard ranking.",
      rules:
        "1. Strictly no plagiarism or external code sharing.\n2. Submissions evaluated automatically.\n3. Ranking determined by total score and submission penalty time.",
      status: "live",
      startTime: new Date(now.getTime() - 30 * 60 * 1000),
      endTime: new Date(now.getTime() + 90 * 60 * 1000),
      durationMinutes: 120,
      entryFeePaise: 0,
      prizePoolPaise: 0,
      maxParticipants: 500,
      currentParticipants: player ? 1 : 0,
      registeredUserIds: player ? [player._id] : [],
      problemIds: [problem1._id, problem2._id],
      isPublished: true,
      isRated: true,
    },
    { upsert: true, new: true }
  );

  // 7. Seed Upcoming Contest
  await Contest.findOneAndUpdate(
    { slug: "weekend-code-cup-2026" },
    {
      title: "Weekend Code Cup 2026",
      slug: "weekend-code-cup-2026",
      description:
        "Sharpen your skills across data structures, graph traversals, and dynamic programming.",
      rules: "Standard SkillHill competition rules apply.",
      status: "upcoming",
      startTime: new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000),
      endTime: new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000 + 120 * 60 * 1000),
      durationMinutes: 120,
      entryFeePaise: 0,
      prizePoolPaise: 0,
      maxParticipants: 1000,
      currentParticipants: 0,
      registeredUserIds: [],
      problemIds: [problem1._id, problem3._id, problem4._id],
      isPublished: true,
      isRated: true,
    },
    { upsert: true, new: true }
  );

  logger.info("SkillHill platform database seeded successfully with problems, study plans, and rated contests!");
}

if (process.argv[1]?.includes("seed-platform")) {
  seedPlatform()
    .then(async () => {
      await disconnectMongo();
      process.exit(0);
    })
    .catch(async (err) => {
      logger.error({ err }, "Seed error");
      await disconnectMongo();
      process.exit(1);
    });
}
