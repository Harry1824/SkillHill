import { createApp } from "./app.js";
import { getEnv } from "./config/env.js";
import { connectMongo, disconnectMongo } from "./config/database.js";
import { getRedisClient, disconnectRedis } from "./config/redis.js";
import { logger } from "./infrastructure/logger.js";

async function bootstrap() {
  const env = getEnv();

  // 1. Establish database connection before accepting traffic
  await connectMongo();

  // 2. Initialize Redis client defensively
  try {
    getRedisClient();
  } catch (redisErr) {
    logger.warn({ err: redisErr }, "Redis client init warning; fallback active");
  }

  // 3. Create and mount Express application
  const app = createApp();

  const server = app.listen(env.PORT, "0.0.0.0", () => {
    logger.info(
      {
        port: env.PORT,
        host: "0.0.0.0",
        environment: env.NODE_ENV,
        paymentsEnabled: env.PAYMENT_ENABLED,
      },
      `SkillHill API Server listening on 0.0.0.0:${env.PORT}`
    );
  });

  const shutdown = async (signal: string) => {
    logger.info(`Received ${signal}. Initiating graceful shutdown...`);
    server.close(async () => {
      logger.info("HTTP server closed.");
      await disconnectMongo().catch(() => {});
      await disconnectRedis().catch(() => {});
      logger.info("Database connections closed. Exiting process.");
      process.exit(0);
    });

    // Force close if graceful shutdown takes longer than 10 seconds
    setTimeout(() => {
      logger.error("Graceful shutdown timeout exceeded. Forcing exit.");
      process.exit(1);
    }, 10000).unref();
  };

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}

bootstrap().catch((err) => {
  // eslint-disable-next-line no-console
  console.error("Fatal error during API bootstrap:", err);
  process.exit(1);
});
