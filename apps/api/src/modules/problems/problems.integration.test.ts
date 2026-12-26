import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import { createApp } from "../../app.js";
import { connectMongo, disconnectMongo } from "../../config/database.js";
import { Problem } from "./models/problem.model.js";

describe("Problems API Integration Tests", () => {
  const app = createApp();

  beforeAll(async () => {
    await connectMongo();
  });

  afterAll(async () => {
    await disconnectMongo();
  });

  it("GET /api/problems returns paginated problem catalog", async () => {
    const res = await request(app).get("/api/problems");

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);

    const firstProblem = res.body.data[0];
    expect(firstProblem).toHaveProperty("slug");
    expect(firstProblem).toHaveProperty("title");
    expect(firstProblem).toHaveProperty("difficulty");
  });

  it("GET /api/problems/:slug returns problem details and masks hidden test cases", async () => {
    const res = await request(app).get("/api/problems/two-sum");

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.title).toBe("Two Sum");
    expect(res.body.data.sampleTestCases.length).toBeGreaterThanOrEqual(1);

    // Verify all returned test cases are sample test cases
    for (const tc of res.body.data.sampleTestCases) {
      expect(tc.isSample).toBe(true);
    }
  });

  it("GET /api/problems/:slug returns 404 for nonexistent problem", async () => {
    const res = await request(app).get("/api/problems/nonexistent-problem-slug");

    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });
});
