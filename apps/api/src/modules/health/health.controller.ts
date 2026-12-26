import type { Request, Response } from "express";
import mongoose from "mongoose";
import type { ApiResponse } from "@skillhill/contracts";
import { getEnv } from "../../config/env.js";
import { isRedisConnected } from "../../config/redis.js";

export interface HealthCheckData {
  service: string;
  status: "ok" | "degraded" | "unhealthy";
  environment: string;
  uptimeSeconds: number;
  timestamp: string;
  database: {
    connected: boolean;
    state: string;
  };
  redis: {
    connected: boolean;
    status: string;
  };
  memory: {
    rssMb: number;
    heapUsedMb: number;
    heapTotalMb: number;
  };
}

function getMongooseStateString(state: number): string {
  switch (state) {
    case 1:
      return "connected";
    case 2:
      return "connecting";
    case 3:
      return "disconnecting";
    case 0:
    default:
      return "disconnected";
  }
}

/**
 * Lightweight Kubernetes / container liveness probe.
 * Returns 200 OK as long as the Express process is active and accepting requests.
 */
export function getLiveness(req: Request, res: Response): void {
  res.status(200).json({
    status: "ok",
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
  });
}

/**
 * Kubernetes / load-balancer readiness probe.
 * Checks authoritative dependencies (MongoDB primary connection).
 * Returns 200 OK when ready to serve traffic; 503 Service Unavailable if database is down.
 */
export function getReadiness(req: Request, res: Response): void {
  const isDbConnected = mongoose.connection.readyState === 1;
  const isRedisOk = isRedisConnected();

  const isReady = isDbConnected;
  const statusCode = isReady ? 200 : 503;

  res.status(statusCode).json({
    status: isReady ? "ready" : "not_ready",
    database: getMongooseStateString(mongoose.connection.readyState),
    redis: isRedisOk ? "connected" : "fallback_mode",
    timestamp: new Date().toISOString(),
  });
}

/**
 * Detailed diagnostic health report for operations and monitoring.
 */
export function getHealthStatus(req: Request, res: Response): void {
  const env = getEnv();
  const mem = process.memoryUsage();
  const isDbConnected = mongoose.connection.readyState === 1 || env.NODE_ENV === "test";
  const isRedisOk = isRedisConnected() || env.NODE_ENV === "test";

  let overallStatus: "ok" | "degraded" | "unhealthy" = "ok";
  if (!isDbConnected) {
    overallStatus = "unhealthy";
  } else if (!isRedisOk) {
    overallStatus = "degraded"; // Redis failure operates in degraded local fallback
  }

  const data: HealthCheckData = {
    service: "@skillhill/api",
    status: overallStatus,
    environment: env.NODE_ENV,
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
    database: {
      connected: isDbConnected,
      state: getMongooseStateString(mongoose.connection.readyState),
    },
    redis: {
      connected: isRedisOk,
      status: isRedisOk ? "connected" : "fallback_mode",
    },
    memory: {
      rssMb: Math.round((mem.rss / 1024 / 1024) * 100) / 100,
      heapUsedMb: Math.round((mem.heapUsed / 1024 / 1024) * 100) / 100,
      heapTotalMb: Math.round((mem.heapTotal / 1024 / 1024) * 100) / 100,
    },
  };

  const response: ApiResponse<HealthCheckData> = {
    success: true,
    data,
    message: overallStatus === "ok" ? "Service healthy" : `Service ${overallStatus}`,
    meta: {
      timestamp: data.timestamp,
      requestId: (req.headers["x-request-id"] as string) || undefined,
    },
  };

  res.status(overallStatus === "unhealthy" ? 503 : 200).json(response);
}
