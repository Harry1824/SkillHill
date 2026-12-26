/**
 * Sanitizes and escapes user input for safe usage in MongoDB $regex queries.
 * Prevents ReDoS (Regular Expression Denial of Service) and regex injection attacks.
 */
export function escapeRegex(input: unknown, maxLength = 100): string | null {
  if (typeof input !== "string") {
    return null;
  }
  const trimmed = input.trim();
  if (!trimmed) {
    return null;
  }
  // Enforce bounded length
  const bounded = trimmed.slice(0, maxLength);
  // Escape all special regex metacharacters: .*+?^${}()|[]\
  return bounded.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
