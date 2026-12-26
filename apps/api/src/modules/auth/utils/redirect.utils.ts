/**
 * Sanitizes destination URLs to strictly prevent open redirects and portal crossing.
 */
export function sanitizePlayerDestination(target?: unknown): string {
  if (typeof target !== "string" || !target) {
    return "/dashboard";
  }
  const trimmed = target.trim();
  // Reject non-relative paths, protocol-relative URLs, backslashes, or control characters
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.includes("\\") ||
    /[\x00-\x1F\x7F]/.test(trimmed)
  ) {
    return "/dashboard";
  }
  // Strictly prevent player login from redirecting into admin routes
  if (trimmed.startsWith("/admin")) {
    return "/dashboard";
  }
  return trimmed;
}
