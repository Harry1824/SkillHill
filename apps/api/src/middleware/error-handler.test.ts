import { describe, it, expect } from "vitest";
import express from "express";
import request from "supertest";
import { z } from "zod";
import { AppError, errorHandler } from "./error-handler.js";

describe("Centralized Error Handling Middleware", () => {
  function createTestApp() {
    const app = express();
    app.use(express.json());

    app.get("/test-app-error", (_req, _res, next) => {
      next(AppError.badRequest("Invalid input payload", "INVALID_PAYLOAD"));
    });

    app.get("/test-unauthorized", (_req, _res, next) => {
      next(AppError.unauthorized("Authentication required", "AUTH_REQUIRED"));
    });

    app.post("/test-zod", (req, _res, next) => {
      const schema = z.object({
        email: z.string().email(),
        amount: z.number().positive(),
      });
      const result = schema.safeParse(req.body);
      if (!result.success) {
        return next(result.error);
      }
      return _res.json({ ok: true });
    });

    app.get("/test-unexpected", (_req, _res, next) => {
      next(new Error("Unexpected database disconnection"));
    });

    app.use(errorHandler);
    return app;
  }

  it("handles AppError with correct status, envelope, and code", async () => {
    const app = createTestApp();
    const res = await request(app).get("/test-app-error");

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe("INVALID_PAYLOAD");
    expect(res.body.error.message).toBe("Invalid input payload");
    expect(res.body.error.statusCode).toBe(400);
    expect(res.body.error.timestamp).toBeDefined();
  });

  it("handles unauthorized AppError with 401 status", async () => {
    const app = createTestApp();
    const res = await request(app).get("/test-unauthorized");

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe("AUTH_REQUIRED");
  });

  it("handles ZodError with 400 and structured details array", async () => {
    const app = createTestApp();
    const res = await request(app)
      .post("/test-zod")
      .send({ email: "invalid-email", amount: -10 });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    expect(Array.isArray(res.body.error.details)).toBe(true);
    expect(res.body.error.details.length).toBeGreaterThan(0);
  });

  it("catches unhandled exceptions safely with 500 error", async () => {
    const app = createTestApp();
    const res = await request(app).get("/test-unexpected");

    expect(res.status).toBe(500);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe("INTERNAL_SERVER_ERROR");
  });
});
