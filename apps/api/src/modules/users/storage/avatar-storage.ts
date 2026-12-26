import fs from "fs";
import path from "path";
import crypto from "crypto";
import { getEnv } from "../../../config/env.js";
import { logger } from "../../../infrastructure/logger.js";

export interface UploadResult {
  url: string;
  key: string;
}

export interface IAvatarStorageAdapter {
  upload(fileBuffer: Buffer, mimeType: string, originalFilename: string): Promise<UploadResult>;
  delete(key: string): Promise<void>;
}

/**
 * Local persistent disk storage adapter.
 * Used for development, local testing, and deployments where cloud credentials are not supplied.
 */
export class LocalAvatarStorageAdapter implements IAvatarStorageAdapter {
  private baseDir: string;

  constructor(baseDir?: string) {
    const env = getEnv();
    this.baseDir = baseDir || path.resolve(process.cwd(), env.AVATAR_UPLOAD_DIR || "uploads/avatars");
    if (!fs.existsSync(this.baseDir)) {
      fs.mkdirSync(this.baseDir, { recursive: true });
    }
  }

  async upload(fileBuffer: Buffer, _mimeType: string, originalFilename: string): Promise<UploadResult> {
    const env = getEnv();
    const ext = path.extname(originalFilename) || ".webp";
    const filename = `avatar-${crypto.randomUUID()}${ext}`;
    const filePath = path.join(this.baseDir, filename);

    await fs.promises.writeFile(filePath, fileBuffer);

    const baseUrl = env.API_BASE_URL || "http://localhost:5000";
    const url = `${baseUrl}/uploads/avatars/${filename}`;

    return { url, key: filename };
  }

  async delete(key: string): Promise<void> {
    if (!key) return;
    try {
      // Prevent directory traversal
      const safeKey = path.basename(key);
      const filePath = path.join(this.baseDir, safeKey);
      if (fs.existsSync(filePath)) {
        await fs.promises.unlink(filePath);
      }
    } catch (err: any) {
      logger.warn({ key, err: err?.message }, "Failed to delete local avatar file from disk");
    }
  }
}

/**
 * Cloudinary persistent object-storage adapter.
 * Uses secure server-side authenticated REST API requests without exposing credentials.
 */
export class CloudinaryAvatarStorageAdapter implements IAvatarStorageAdapter {
  private cloudName: string;
  private apiKey: string;
  private apiSecret: string;

  constructor(cloudName: string, apiKey: string, apiSecret: string) {
    this.cloudName = cloudName;
    this.apiKey = apiKey;
    this.apiSecret = apiSecret;
  }

  async upload(fileBuffer: Buffer, _mimeType: string, _originalFilename: string): Promise<UploadResult> {
    const timestamp = Math.floor(Date.now() / 1000);
    const publicId = `skillhill_avatar_${crypto.randomUUID()}`;
    const folder = "avatars";

    // Create Cloudinary signature: folder=avatars&public_id=...&timestamp=...<secret>
    const toSign = `folder=${folder}&public_id=${publicId}&timestamp=${timestamp}${this.apiSecret}`;
    const signature = crypto.createHash("sha1").update(toSign).digest("hex");

    const formData = new FormData();
    const blob = new Blob([fileBuffer]);
    formData.append("file", blob, `${publicId}.webp`);
    formData.append("api_key", this.apiKey);
    formData.append("timestamp", String(timestamp));
    formData.append("folder", folder);
    formData.append("public_id", publicId);
    formData.append("signature", signature);

    const uploadUrl = `https://api.cloudinary.com/v1_1/${this.cloudName}/image/upload`;
    const res = await fetch(uploadUrl, {
      method: "POST",
      body: formData,
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      logger.error({ status: res.status, body: errText }, "Cloudinary avatar upload failed");
      throw new Error("Failed to upload avatar to cloud storage provider");
    }

    const data = (await res.json()) as { secure_url?: string; public_id?: string };
    if (!data.secure_url || !data.public_id) {
      throw new Error("Cloud storage provider did not return image URL");
    }

    return {
      url: data.secure_url,
      key: data.public_id,
    };
  }

  async delete(key: string): Promise<void> {
    if (!key) return;
    try {
      const timestamp = Math.floor(Date.now() / 1000);
      const toSign = `public_id=${key}&timestamp=${timestamp}${this.apiSecret}`;
      const signature = crypto.createHash("sha1").update(toSign).digest("hex");

      const params = new URLSearchParams({
        public_id: key,
        api_key: this.apiKey,
        timestamp: String(timestamp),
        signature,
      });

      const destroyUrl = `https://api.cloudinary.com/v1_1/${this.cloudName}/image/destroy`;
      const res = await fetch(destroyUrl, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: params.toString(),
      });

      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        logger.warn({ key, status: res.status, body: errText }, "Cloudinary avatar deletion returned non-ok");
      }
    } catch (err: any) {
      logger.warn({ key, err: err?.message }, "Failed to delete avatar from Cloudinary");
    }
  }
}

let activeAdapter: IAvatarStorageAdapter | null = null;

export function getAvatarStorageAdapter(): IAvatarStorageAdapter {
  if (activeAdapter) {
    return activeAdapter;
  }

  const env = getEnv();
  const cloudName = env.CLOUDINARY_CLOUD_NAME || process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = env.CLOUDINARY_API_KEY || process.env.CLOUDINARY_API_KEY;
  const apiSecret = env.CLOUDINARY_API_SECRET || process.env.CLOUDINARY_API_SECRET;

  if (cloudName && apiKey && apiSecret) {
    activeAdapter = new CloudinaryAvatarStorageAdapter(cloudName, apiKey, apiSecret);
  } else {
    activeAdapter = new LocalAvatarStorageAdapter();
  }

  return activeAdapter;
}

export function isCloudinaryConfigured(): boolean {
  const env = getEnv();
  const cloudName = env.CLOUDINARY_CLOUD_NAME || process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = env.CLOUDINARY_API_KEY || process.env.CLOUDINARY_API_KEY;
  const apiSecret = env.CLOUDINARY_API_SECRET || process.env.CLOUDINARY_API_SECRET;
  return Boolean(cloudName && apiKey && apiSecret);
}

export function isCustomAvatarStorageActive(): boolean {
  return isCloudinaryConfigured() || activeAdapter !== null;
}

export function setAvatarStorageAdapterForTesting(adapter: IAvatarStorageAdapter | null): void {
  activeAdapter = adapter;
}
