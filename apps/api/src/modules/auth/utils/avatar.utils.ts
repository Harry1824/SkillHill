/**
 * Centralized effective-avatar resolution and image file validation utilities.
 */

export interface AvatarCandidate {
  customAvatarUrl?: string | null;
  googleAvatarUrl?: string | null;
  githubAvatarUrl?: string | null;
  avatarUrl?: string | null;
}

/**
 * Returns the effective avatar according to the centralized priority rule:
 * 1. custom avatar first (highest priority)
 * 2. available provider avatar (Google / GitHub)
 * 3. legacy avatarUrl (backward compatibility)
 * 4. undefined (triggers default initials on frontend)
 */
export function getEffectiveAvatar(candidate: AvatarCandidate): string | undefined {
  if (candidate.customAvatarUrl && candidate.customAvatarUrl.trim() !== "") {
    return candidate.customAvatarUrl.trim();
  }
  if (candidate.googleAvatarUrl && candidate.googleAvatarUrl.trim() !== "") {
    return candidate.googleAvatarUrl.trim();
  }
  if (candidate.githubAvatarUrl && candidate.githubAvatarUrl.trim() !== "") {
    return candidate.githubAvatarUrl.trim();
  }
  if (candidate.avatarUrl && candidate.avatarUrl.trim() !== "") {
    return candidate.avatarUrl.trim();
  }
  return undefined;
}

export type SupportedImageFormat = "jpeg" | "png" | "webp";

/**
 * Validates actual file contents by inspecting magic bytes in the header buffer.
 * Rejects disguised files or arbitrary payloads.
 */
export function detectImageType(buffer: Buffer): SupportedImageFormat | null {
  if (!buffer || buffer.length < 12) {
    return null;
  }

  // JPEG / JPG: 0xFF 0xD8 0xFF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "jpeg";
  }

  // PNG: 0x89 0x50 0x4E 0x47 0x0D 0x0A 0x1A 0x0A (\x89PNG\r\n\x1a\n)
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "png";
  }

  // WebP: 'RIFF' at offset 0, 'WEBP' at offset 8
  // 0x52 ('R'), 0x49 ('I'), 0x46 ('F'), 0x46 ('F')
  // 0x57 ('W'), 0x45 ('E'), 0x42 ('B'), 0x50 ('P')
  if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return "webp";
  }

  return null;
}
