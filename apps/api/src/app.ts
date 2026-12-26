import express, { type Express } from "express";
import cookieParser from "cookie-parser";
import path from "path";
import fs from "fs";
import { getEnv } from "./config/env.js";
import { configureSecurityHeaders, configureCors } from "./middleware/security.js";
import { csrfProtection } from "./middleware/csrf.js";
import { requestLogger } from "./middleware/request-logger.js";
import { errorHandler, AppError } from "./middleware/error-handler.js";
import { healthRouter } from "./modules/health/health.routes.js";
import { rootRouter } from "./modules/index.js";

export function createApp(): Express {
  const app = express();

  // 1. Trust reverse proxy headers
  app.set("trust proxy", 1);

  // 2. Global Security Headers & CORS
  app.use(configureSecurityHeaders());
  app.use(configureCors());

  // 3. Cookie parser
  app.use(cookieParser());

  // 4. Body parsers with bounded payload limits (Anti-DoS)
  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ extended: true, limit: "1mb" }));

  // 5. CSRF Protection for mutating requests
  app.use(csrfProtection);

  // 6. Request Logging & Correlation ID
  app.use(requestLogger);

  // 6.5. Locally persisted avatars static route
  const env = getEnv();
  const avatarUploadDir = path.resolve(process.cwd(), env.AVATAR_UPLOAD_DIR || "uploads/avatars");
  if (!fs.existsSync(avatarUploadDir)) {
    fs.mkdirSync(avatarUploadDir, { recursive: true });
  }
  app.use("/uploads/avatars", express.static(avatarUploadDir));

  // 7. Direct Root Health Endpoint (for orchestrators / load balancers)
  app.use("/health", healthRouter);

  // 8. API Route Tree
  app.use("/api", rootRouter);

  // 7. Unmatched Route Handler (404)
  app.use("*", (req, _res, next) => {
    next(AppError.notFound(`Cannot ${req.method} ${req.originalUrl}`));
  });

  // 8. Centralized Error Handling Middleware
  app.use(errorHandler);

  return app;
}
