import { describe, it, expect } from "vitest";
import request from "supertest";
import { createApp } from "../../app.js";

describe("Health Check System Endpoint", () => {
  const app = createApp();

  it("returns 200 OK on GET /health with service metadata", async () => {
    const res = await request(app).get("/health");

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.service).toBe("@skillhill/api");
    expect(res.body.data.status).toBe("ok");
    expect(typeof res.body.data.uptimeSeconds).toBe("number");
    expect(res.body.data.memory).toBeDefined();
    expect(res.body.data.memory.rssMb).toBeGreaterThan(0);
  });

  it("returns 200 OK on GET /health/live with process uptime", async () => {
    const res = await request(app).get("/health/live");

    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
    expect(typeof res.body.uptimeSeconds).toBe("number");
  });

  it("returns 503 on GET /health/ready when database is disconnected in isolated unit test", async () => {
    const res = await request(app).get("/health/ready");

    expect(res.status).toBe(503);
    expect(res.body.status).toBe("not_ready");
    expect(res.body.database).toBe("disconnected");
  });

  it("returns 404 for unknown endpoints in consistent envelope", async () => {
    const res = await request(app).get("/api/non-existent-endpoint");

    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe("NOT_FOUND");
    expect(res.body.error.message).toContain("Cannot GET /api/non-existent-endpoint");
  });
});
