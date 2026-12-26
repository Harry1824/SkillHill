/**
 * API Readiness & Cold-Start Resilience Utility
 *
 * Render's free tier spins down Express Web Services after 15 minutes of inactivity.
 * When waking, Render returns transient 502/503/504 errors or takes 30-50s to spin up.
 *
 * This utility:
 * 1. Checks `/health/ready` via the Vercel same-origin proxy (never calling Render directly).
 * 2. Provides background warm-up on login/register page load (non-blocking).
 * 3. Proactively holds OAuth clicks while polling with progressive backoff and bounded timeout.
 * 4. Prevents duplicate requests, double-clicks, and raw 502 Vercel error screens.
 */

export interface ReadinessStatusUpdate {
  phase: "checking" | "waking" | "ready" | "timeout" | "error";
  message: string;
  attempt: number;
  elapsedMs: number;
}

export interface WaitForApiReadyOptions {
  /** Maximum total time to wait for API readiness in milliseconds (default: 65,000ms) */
  timeoutMs?: number;
  /** Initial delay between probe attempts in milliseconds (default: 1,500ms) */
  initialIntervalMs?: number;
  /** Maximum delay between probe attempts in milliseconds (default: 3,000ms) */
  maxIntervalMs?: number;
  /** Timeout for an individual health check request (default: 8,000ms) */
  perRequestTimeoutMs?: number;
  /** Optional callback to notify caller of progress and human-friendly status messages */
  onStatusUpdate?: (update: ReadinessStatusUpdate) => void;
  /** Optional AbortSignal to cancel waiting on user interaction or unmount */
  signal?: AbortSignal;
  /** If true, ignores cached readiness and forces a fresh check */
  forceCheck?: boolean;
}

/** Freshness window (in ms) where a recent successful readiness check is trusted (45 seconds) */
const READINESS_CACHE_TTL_MS = 45_000;

let lastReadyTimestamp = 0;
let inFlightProbePromise: Promise<boolean> | null = null;

/**
 * Resolves the health ready endpoint URL.
 * In browser: uses relative "/health/ready" so it passes through the Vercel same-origin rewrite.
 * In SSR/Node test environment: uses configured base URL or localhost fallback.
 */
export function getHealthReadyUrl(): string {
  if (typeof window !== "undefined") {
    const publicUrl = process.env.NEXT_PUBLIC_API_URL;
    if (publicUrl && publicUrl.trim() !== "" && publicUrl.startsWith("http")) {
      return `${publicUrl.replace(/\/+$/, "")}/health/ready`;
    }
    return "/health/ready";
  }
  const base = (
    process.env.API_BASE_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    "http://localhost:5000"
  ).replace(/\/+$/, "");
  return `${base}/health/ready`;
}

/**
 * Checks if the API was verified ready within the cache freshness window.
 */
export function isApiKnownReady(): boolean {
  return Date.now() - lastReadyTimestamp < READINESS_CACHE_TTL_MS;
}

/**
 * Manually marks the API as ready (or resets for testing).
 */
export function setApiKnownReady(isReady: boolean): void {
  lastReadyTimestamp = isReady ? Date.now() : 0;
}

/**
 * Performs a single probe against /health/ready.
 * Returns true if 200 OK and status === "ready". Returns false on any cold-start/network error.
 */
export async function probeHealthReadyOnce(signal?: AbortSignal, perRequestTimeoutMs = 8000): Promise<boolean> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), perRequestTimeoutMs);

  const combinedAbortHandler = () => controller.abort();
  if (signal) {
    if (signal.aborted) {
      clearTimeout(timeoutId);
      return false;
    }
    signal.addEventListener("abort", combinedAbortHandler, { once: true });
  }

  try {
    const url = getHealthReadyUrl();
    const res = await fetch(url, {
      method: "GET",
      headers: {
        Accept: "application/json",
        "X-SkillHill-Client": "1",
      },
      cache: "no-store",
      signal: controller.signal,
    });

    if (!res.ok) {
      return false;
    }

    const data = await res.json().catch(() => null);
    if (data && data.status === "ready") {
      lastReadyTimestamp = Date.now();
      return true;
    }
    return false;
  } catch {
    return false;
  } finally {
    clearTimeout(timeoutId);
    if (signal) {
      signal.removeEventListener("abort", combinedAbortHandler);
    }
  }
}

/**
 * Non-blocking background warm-up.
 * Triggered on login/register page load to wake Render early without blocking rendering or user interaction.
 */
export function warmupApi(): void {
  if (typeof window === "undefined" || isApiKnownReady()) {
    return;
  }

  if (inFlightProbePromise) {
    return;
  }

  // Fire-and-forget probe; if asleep, Render begins spinning up
  inFlightProbePromise = probeHealthReadyOnce(undefined, 10_000)
    .catch(() => false)
    .finally(() => {
      inFlightProbePromise = null;
    });
}

/**
 * Bounded polling utility that ensures the API is awake and ready before navigating or submitting.
 * Handles Render cold starts (30-50s) with progressive backoff and informative progress updates.
 */
export async function waitForApiReady(options: WaitForApiReadyOptions = {}): Promise<boolean> {
  const {
    timeoutMs = 65_000,
    initialIntervalMs = 1_500,
    maxIntervalMs = 3_000,
    perRequestTimeoutMs = 8_000,
    onStatusUpdate,
    signal,
    forceCheck = false,
  } = options;

  if (signal?.aborted) {
    return false;
  }

  // If already known ready and fresh check not forced, proceed immediately
  if (!forceCheck && isApiKnownReady()) {
    onStatusUpdate?.({
      phase: "ready",
      message: "Server is ready.",
      attempt: 0,
      elapsedMs: 0,
    });
    return true;
  }

  const startTime = Date.now();
  let attempt = 0;
  let currentInterval = initialIntervalMs;

  const initialMsg = "Waking up Skill Hill's server… This can take up to a minute on the free hosting plan.";
  onStatusUpdate?.({
    phase: "checking",
    message: initialMsg,
    attempt: 0,
    elapsedMs: 0,
  });

  while (Date.now() - startTime < timeoutMs) {
    if (signal?.aborted) {
      return false;
    }

    attempt++;
    const elapsed = Date.now() - startTime;

    // Provide friendly progressive messaging as time elapses
    let updateMessage = initialMsg;
    if (elapsed > 10_000 && elapsed <= 25_000) {
      updateMessage = "Starting up container and dependencies… Please stay on this page.";
    } else if (elapsed > 25_000) {
      updateMessage = "Almost ready! Establishing database connection and security checks…";
    }

    onStatusUpdate?.({
      phase: attempt === 1 ? "checking" : "waking",
      message: updateMessage,
      attempt,
      elapsedMs: elapsed,
    });

    const isReady = await probeHealthReadyOnce(signal, perRequestTimeoutMs);
    if (isReady) {
      onStatusUpdate?.({
        phase: "ready",
        message: "Server is ready! Proceeding…",
        attempt,
        elapsedMs: Date.now() - startTime,
      });
      return true;
    }

    if (signal?.aborted) {
      return false;
    }

    // Wait with progressive backoff before the next check
    const remainingTime = timeoutMs - (Date.now() - startTime);
    if (remainingTime <= 0) {
      break;
    }

    const waitDuration = Math.min(currentInterval, remainingTime);
    await new Promise((resolve) => setTimeout(resolve, waitDuration));

    currentInterval = Math.min(Math.round(currentInterval * 1.25), maxIntervalMs);
  }

  // Timeout reached without confirmation
  onStatusUpdate?.({
    phase: "timeout",
    message: "Skill Hill's server took too long to respond. Please check your connection and try again.",
    attempt,
    elapsedMs: Date.now() - startTime,
  });

  return false;
}
