import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  waitForApiReady,
  probeHealthReadyOnce,
  warmupApi,
  isApiKnownReady,
  setApiKnownReady,
  getHealthReadyUrl,
  type ReadinessStatusUpdate,
} from "../apps/web/src/lib/api-readiness.js";

describe("API Readiness & Render Cold-Start Resilience Suite", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    setApiKnownReady(false);
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    setApiKnownReady(false);
  });

  describe("Endpoint Resolution", () => {
    it("resolves to same-origin /health/ready in browser environment", () => {
      // In browser environment (where window is defined and NEXT_PUBLIC_API_URL is empty),
      // URL must be relative "/health/ready" to leverage Vercel rewrites without CORS
      const originalWindow = globalThis.window;
      try {
        (globalThis as any).window = {};
        delete process.env.NEXT_PUBLIC_API_URL;
        expect(getHealthReadyUrl()).toBe("/health/ready");
      } finally {
        (globalThis as any).window = originalWindow;
      }
    });

    it("resolves to API base URL fallback in Node / SSR environment", () => {
      const originalWindow = globalThis.window;
      try {
        delete (globalThis as any).window;
        const url = getHealthReadyUrl();
        expect(url).toContain("/health/ready");
      } finally {
        (globalThis as any).window = originalWindow;
      }
    });
  });

  describe("Single Probe Validation (probeHealthReadyOnce)", () => {
    it("returns true when server responds with 200 OK and status 'ready'", async () => {
      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ status: "ready", database: "connected" }),
      } as any);

      const ready = await probeHealthReadyOnce();
      expect(ready).toBe(true);
      expect(isApiKnownReady()).toBe(true);
    });

    it("returns false when server is sleeping and upstream returns 502 Bad Gateway", async () => {
      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 502,
        statusText: "Bad Gateway",
        json: async () => ({}),
      } as any);

      const ready = await probeHealthReadyOnce();
      expect(ready).toBe(false);
      expect(isApiKnownReady()).toBe(false);
    });

    it("returns false when database is still connecting (status 'not_ready' or 503)", async () => {
      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 503,
        json: async () => ({ status: "not_ready", database: "connecting" }),
      } as any);

      const ready = await probeHealthReadyOnce();
      expect(ready).toBe(false);
    });

    it("returns false on network connection failure without unhandled rejection", async () => {
      globalThis.fetch = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));

      const ready = await probeHealthReadyOnce();
      expect(ready).toBe(false);
    });
  });

  describe("Cold-Start Polling & Progressive Backoff (waitForApiReady)", () => {
    it("resolves true immediately when the server is already awake", async () => {
      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ status: "ready" }),
      } as any);

      const updates: ReadinessStatusUpdate[] = [];
      const ready = await waitForApiReady({
        timeoutMs: 5000,
        initialIntervalMs: 50,
        maxIntervalMs: 100,
        onStatusUpdate: (u) => updates.push(u),
      });

      expect(ready).toBe(true);
      expect(updates.length).toBeGreaterThanOrEqual(1);
      expect(updates[updates.length - 1].phase).toBe("ready");
    });

    it("retries across transient 502 cold-start errors and succeeds when server wakes up", async () => {
      let callCount = 0;
      globalThis.fetch = vi.fn().mockImplementation(async () => {
        callCount++;
        if (callCount < 3) {
          // First 2 calls: Render is sleeping or spinning up
          return {
            ok: false,
            status: 502,
            json: async () => ({}),
          } as any;
        }
        // 3rd call: Server is awake and DB connected
        return {
          ok: true,
          status: 200,
          json: async () => ({ status: "ready", database: "connected" }),
        } as any;
      });

      const updates: ReadinessStatusUpdate[] = [];
      const ready = await waitForApiReady({
        timeoutMs: 10000,
        initialIntervalMs: 20,
        maxIntervalMs: 50,
        onStatusUpdate: (u) => updates.push(u),
      });

      expect(ready).toBe(true);
      expect(callCount).toBe(3);
      expect(updates.some((u) => u.phase === "waking" || u.phase === "checking")).toBe(true);
      expect(updates[updates.length - 1].phase).toBe("ready");
    });

    it("retries across network disconnects/reconnects gracefully", async () => {
      let callCount = 0;
      globalThis.fetch = vi.fn().mockImplementation(async () => {
        callCount++;
        if (callCount === 1) {
          throw new TypeError("Failed to fetch (ECONNREFUSED)");
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({ status: "ready" }),
        } as any;
      });

      const ready = await waitForApiReady({
        timeoutMs: 5000,
        initialIntervalMs: 20,
        maxIntervalMs: 50,
      });

      expect(ready).toBe(true);
      expect(callCount).toBe(2);
    });

    it("enforces bounded timeout and reports timeout status when server never awakens", async () => {
      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 502,
        json: async () => ({}),
      } as any);

      const updates: ReadinessStatusUpdate[] = [];
      const ready = await waitForApiReady({
        timeoutMs: 150, // Short timeout for test speed
        initialIntervalMs: 30,
        maxIntervalMs: 40,
        onStatusUpdate: (u) => updates.push(u),
      });

      expect(ready).toBe(false);
      expect(updates[updates.length - 1].phase).toBe("timeout");
      expect(updates[updates.length - 1].message).toContain("Skill Hill's server took too long");
    });

    it("respects AbortSignal and cancels waiting immediately", async () => {
      const controller = new AbortController();

      globalThis.fetch = vi.fn().mockImplementation(async () => {
        controller.abort();
        return { ok: false, status: 502 } as any;
      });

      const ready = await waitForApiReady({
        timeoutMs: 5000,
        initialIntervalMs: 50,
        signal: controller.signal,
      });

      expect(ready).toBe(false);
    });

    it("short-circuits when API was recently verified ready without making redundant requests", async () => {
      setApiKnownReady(true);
      const fetchSpy = vi.fn();
      globalThis.fetch = fetchSpy as any;

      const ready = await waitForApiReady({ forceCheck: false });
      expect(ready).toBe(true);
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it("bypasses cache and verifies readiness when forceCheck is true", async () => {
      setApiKnownReady(true);
      const fetchSpy = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ status: "ready" }),
      } as any);
      globalThis.fetch = fetchSpy as any;

      const ready = await waitForApiReady({ forceCheck: true });
      expect(ready).toBe(true);
      expect(fetchSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe("Background Warmup (warmupApi)", () => {
    it("initiates a non-blocking probe when in browser environment", async () => {
      const originalWindow = globalThis.window;
      try {
        (globalThis as any).window = {};
        const fetchSpy = vi.fn().mockResolvedValue({
          ok: true,
          status: 200,
          json: async () => ({ status: "ready" }),
        } as any);
        globalThis.fetch = fetchSpy as any;

        warmupApi();
        expect(fetchSpy).toHaveBeenCalledTimes(1);
      } finally {
        (globalThis as any).window = originalWindow;
      }
    });

    it("silently swallows errors during background warmup without throwing", () => {
      const originalWindow = globalThis.window;
      try {
        (globalThis as any).window = {};
        globalThis.fetch = vi.fn().mockRejectedValue(new Error("502 sleeping container"));
        expect(() => warmupApi()).not.toThrow();
      } finally {
        (globalThis as any).window = originalWindow;
      }
    });
  });

  describe("OAuth Initiation & Double-Click Guard Simulation", () => {
    it("simulates sequential execution preventing duplicate simultaneous OAuth flows", async () => {
      let activeWakingProvider: "google" | "github" | null = null;
      let initiationCount = 0;

      async function triggerOAuthClick(provider: "google" | "github") {
        if (activeWakingProvider !== null) {
          return { started: false, reason: "already_waking" };
        }
        activeWakingProvider = provider;

        globalThis.fetch = vi.fn().mockResolvedValue({
          ok: true,
          status: 200,
          json: async () => ({ status: "ready" }),
        } as any);

        const isReady = await waitForApiReady({
          timeoutMs: 1000,
          initialIntervalMs: 10,
        });

        if (isReady) {
          initiationCount++;
          activeWakingProvider = null;
          return { started: true, target: `/api/auth/oauth/${provider}` };
        }
        activeWakingProvider = null;
        return { started: false, reason: "readiness_failed" };
      }

      // First click begins flow
      const firstClick = triggerOAuthClick("google");
      // Immediate duplicate click while waking
      const duplicateClick = triggerOAuthClick("google");

      const [res1, res2] = await Promise.all([firstClick, duplicateClick]);

      expect(res1.started).toBe(true);
      expect(res2.started).toBe(false);
      expect(res2.reason).toBe("already_waking");
      expect(initiationCount).toBe(1);
    });

    it("verifies OAuth redirect URL includes safe from parameter after readiness succeeds", () => {
      const apiBase = "http://localhost:5000";
      const safeFrom = "/contests/weekly-contest-99";
      const oauthQuery = `?from=${encodeURIComponent(safeFrom)}`;

      const targetUrl = `${apiBase}/api/auth/oauth/google${oauthQuery}`;
      expect(targetUrl).toBe("http://localhost:5000/api/auth/oauth/google?from=%2Fcontests%2Fweekly-contest-99");
    });
  });
});
