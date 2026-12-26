import type { Request, Response, NextFunction, ErrorRequestHandler } from "express";
import { ZodError } from "zod";
import type { ApiErrorResponse, ApiErrorDetail } from "@skillhill/contracts";
import { logger } from "../infrastructure/logger.js";
import { getEnv } from "../config/env.js";

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly isOperational: boolean;
  public readonly details?: ApiErrorDetail[];

  constructor(
    message: string,
    statusCode = 500,
    code = "INTERNAL_SERVER_ERROR",
    details?: ApiErrorDetail[],
    isOperational = true
  ) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = isOperational;
    Error.captureStackTrace(this, this.constructor);
  }

  static badRequest(message: string, code = "BAD_REQUEST", details?: ApiErrorDetail[]) {
    return new AppError(message, 400, code, details);
  }

  static unauthorized(message = "Authentication required", code = "UNAUTHORIZED") {
    return new AppError(message, 401, code);
  }

  static forbidden(message = "Access denied", code = "FORBIDDEN") {
    return new AppError(message, 403, code);
  }

  static notFound(message = "Resource not found", code = "NOT_FOUND") {
    return new AppError(message, 404, code);
  }

  static conflict(message: string, code = "CONFLICT") {
    return new AppError(message, 409, code);
  }

  static tooManyRequests(message = "Rate limit exceeded", code = "RATE_LIMIT_EXCEEDED") {
    return new AppError(message, 429, code);
  }

  static internal(message = "An unexpected error occurred", code = "INTERNAL_SERVER_ERROR") {
    return new AppError(message, 500, code, undefined, false);
  }

  static serviceUnavailable(message = "Service temporarily unavailable", code = "SERVICE_UNAVAILABLE") {
    return new AppError(message, 503, code);
  }
}

export class BadRequestError extends AppError {
  constructor(message: string, code = "BAD_REQUEST", details?: ApiErrorDetail[]) {
    super(message, 400, code, details);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = "Authentication required", code = "UNAUTHORIZED") {
    super(message, 401, code);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = "Access denied", code = "FORBIDDEN") {
    super(message, 403, code);
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Resource not found", code = "NOT_FOUND") {
    super(message, 404, code);
  }
}

export class ConflictError extends AppError {
  constructor(message: string, code = "CONFLICT") {
    super(message, 409, code);
  }
}

export class ServiceUnavailableError extends AppError {
  constructor(message = "Service temporarily unavailable", code = "SERVICE_UNAVAILABLE") {
    super(message, 503, code);
  }
}

export const errorHandler: ErrorRequestHandler = (
  err: Error | AppError | ZodError,
  req: Request,
  res: Response,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  next: NextFunction
): void => {
  const env = getEnv();
  const requestId = (req.headers["x-request-id"] as string) || undefined;
  const timestamp = new Date().toISOString();

  // 1. Handle Zod Validation Errors
  if (err instanceof ZodError) {
    const details: ApiErrorDetail[] = err.errors.map((e) => ({
      field: e.path.join("."),
      message: e.message,
      code: e.code,
    }));

    const response: ApiErrorResponse = {
      success: false,
      error: {
        message: "Request validation failed",
        code: "VALIDATION_ERROR",
        statusCode: 400,
        details,
        requestId,
        timestamp,
      },
    };

    res.status(400).json(response);
    return;
  }

  // 2. Handle Known Operational Application Errors
  if (err instanceof AppError) {
    if (err.statusCode >= 500) {
      logger.error({ err, path: req.path, method: req.method }, err.message);
    }

    const response: ApiErrorResponse = {
      success: false,
      error: {
        message: err.message,
        code: err.code,
        statusCode: err.statusCode,
        details: err.details,
        requestId,
        timestamp,
      },
    };

    res.status(err.statusCode).json(response);
    return;
  }

  // 3. Handle Unexpected / Unhandled Exceptions (Fail-Safe)
  logger.error(
    {
      err: {
        name: err.name,
        message: err.message,
        stack: err.stack,
      },
      path: req.path,
      method: req.method,
      requestId,
    },
    "Unhandled Internal Server Exception"
  );

  const response: ApiErrorResponse = {
    success: false,
    error: {
      message:
        env.NODE_ENV === "production"
          ? "An unexpected internal server error occurred"
          : err.message || "An unexpected error occurred",
      code: "INTERNAL_SERVER_ERROR",
      statusCode: 500,
      requestId,
      timestamp,
    },
  };

  res.status(500).json(response);
};
