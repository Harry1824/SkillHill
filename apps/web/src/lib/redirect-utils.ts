/**
 * Validates and normalizes destination URLs to strictly prevent open redirects and portal crossing.
 * Returns null if no valid, safe destination is provided.
 */
export function getSafePlayerRedirect(target?: string | null): string | null {
  if (!target) return null;
  const trimmed = target.trim();
  // Prevent protocol-relative URLs (//), external schemes, backslashes, or control characters
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.includes("\\") ||
    /[\x00-\x1F\x7F]/.test(trimmed)
  ) {
    return null;
  }
  // Strictly prevent player login/registration from redirecting into the admin portal
  if (trimmed.startsWith("/admin")) {
    return null;
  }
  return trimmed;
}
