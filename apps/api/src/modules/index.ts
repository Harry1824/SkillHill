import { Router } from "express";
import { healthRouter } from "./health/health.routes.js";
import { createAuthRouter } from "./auth/auth.routes.js";
import { createAdminAuthRouter } from "./auth/admin-auth.routes.js";
import { createKycRouter } from "./kyc/kyc.routes.js";
import { createProblemsRouter } from "./problems/problems.routes.js";
import { createSubmissionsRouter } from "./submissions/submissions.routes.js";
import { createContestsRouter } from "./contests/contests.routes.js";
import { createAdminRouter } from "./admin/admin.routes.js";
import { createWalletRouter } from "./wallet/wallet.routes.js";
import { createContentRouter } from "./content/content.routes.js";
import { createTypingTestRouter } from "./typing-test/typing-test.routes.js";
import { createTypingRewardsRouter } from "./typing-rewards/typing-rewards.routes.js";
import { createStudyPlansRouter } from "./study-plans/study-plans.routes.js";
import { createRatingRouter } from "./rating/rating.routes.js";
import { createUsersRouter } from "./users/users.routes.js";

/**
 * SkillHill API Master Domain Router
 */
export const rootRouter = Router();

// Foundational health endpoints
rootRouter.use("/health", healthRouter);

// Authentication & Identity
rootRouter.use("/auth", createAuthRouter());
rootRouter.use("/users", createUsersRouter());
rootRouter.use("/admin/auth", createAdminAuthRouter());
rootRouter.use("/kyc", createKycRouter());

// Problems & Submissions
rootRouter.use("/problems", createProblemsRouter());
rootRouter.use("/submissions", createSubmissionsRouter());

// Study Plans & Structured Learning Paths
rootRouter.use("/study-plans", createStudyPlansRouter());

// Contests & Virtual Contests & Standings
rootRouter.use("/contests", createContestsRouter());

// Skill Hill Competitive Rating & Leaderboard
rootRouter.use("/rating", createRatingRouter());

// Staff Administration
rootRouter.use("/admin", createAdminRouter());

// Wallet (PAYMENT_ENABLED=false)
rootRouter.use("/wallet", createWalletRouter());

// Typing Speed Test (Practice & Skill Progress)
rootRouter.use("/typing-test", createTypingTestRouter());

// Typing Speed Rewards & Redemption
rootRouter.use("/typing-rewards", createTypingRewardsRouter());

// Marketing Content, FAQs & Recent Winners
rootRouter.use("/", createContentRouter());
