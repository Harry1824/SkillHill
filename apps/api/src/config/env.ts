import { z } from "zod";
import dotenv from "dotenv";

dotenv.config();

const envBoolean = (defaultValue = false) =>
  z
    .union([z.boolean(), z.string()])
    .optional()
    .transform((val) => {
      if (val === undefined || val === null || val === "") return defaultValue;
      if (typeof val === "boolean") return val;
      return val === "true" || val === "1";
    });

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(5000),
  API_BASE_URL: z.string().url().default("http://localhost:5000"),
  FRONTEND_URL: z.string().url().optional(),
  CORS_ORIGINS: z
    .string()
    .default("http://localhost:3000,http://127.0.0.1:3000")
    .transform((val) => val.split(",").map((s) => s.trim())),
  JWT_ACCESS_SECRET: z
    .string()
    .min(16, "JWT_ACCESS_SECRET must be at least 16 characters")
    .default("dev_access_secret_only_for_local_development_must_change_in_prod"),
  JWT_REFRESH_SECRET: z
    .string()
    .min(16, "JWT_REFRESH_SECRET must be at least 16 characters")
    .default("dev_refresh_secret_only_for_local_development_must_change_in_prod"),
  JWT_ISSUER: z.string().default("https://api.skillhill.dev"),
  JWT_AUDIENCE_PLAYER: z.string().default("skillhill-player"),
  JWT_AUDIENCE_ADMIN: z.string().default("skillhill-admin"),
  ENCRYPTION_KEY: z
    .string()
    .default("0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"),
  USER_COOKIE_NAME: z.string().default("sh_user_session"),
  USER_REFRESH_COOKIE_NAME: z.string().default("sh_user_refresh"),
  ADMIN_COOKIE_NAME: z.string().default("sh_admin_session"),
  ADMIN_REFRESH_COOKIE_NAME: z.string().default("sh_admin_refresh"),
  COOKIE_DOMAIN: z.string().optional(),
  COOKIE_SECURE: envBoolean(false),
  MONGODB_URI: z.string().default("mongodb://localhost:27017/skillhill"),
  REDIS_URL: z.string().default("redis://localhost:6379"),
  PAYMENT_ENABLED: envBoolean(false),
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  GOOGLE_REDIRECT_URI: z.string().optional(),
  GITHUB_CLIENT_ID: z.string().optional(),
  GITHUB_CLIENT_SECRET: z.string().optional(),
  GITHUB_REDIRECT_URI: z.string().optional(),
  CLOUDINARY_CLOUD_NAME: z.string().optional(),
  CLOUDINARY_API_KEY: z.string().optional(),
  CLOUDINARY_API_SECRET: z.string().optional(),
  CLOUDINARY_URL: z.string().optional(),
  AVATAR_UPLOAD_DIR: z.string().default("uploads/avatars"),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().positive().optional(),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_FROM: z.string().optional(),
  SMTP_SECURE: envBoolean(true),
  EMAIL_DELIVERY_ENABLED: envBoolean(false),
  CODE_EXECUTION_ENABLED: envBoolean(true),
  JUDGE_ISOLATION_REQUIRED: envBoolean(false),
});

export type EnvConfig = z.infer<typeof envSchema>;

let cachedEnv: EnvConfig | null = null;

export function validateEnv(rawEnv: NodeJS.ProcessEnv = process.env): EnvConfig {
  const result = envSchema.safeParse(rawEnv);

  if (!result.success) {
    const errorDetails = result.error.errors
      .map((err) => `  - ${err.path.join(".")}: ${err.message}`)
      .join("\n");
    throw new Error(`[CRITICAL] Invalid environment configuration:\n${errorDetails}`);
  }

  // Security guardrails in production
  if (result.data.NODE_ENV === "production") {
    if (result.data.JWT_ACCESS_SECRET.includes("dev_access_secret")) {
      throw new Error("[SECURITY FATAL] Production startup rejected: Insecure default JWT_ACCESS_SECRET is set.");
    }
    if (result.data.JWT_REFRESH_SECRET.includes("dev_refresh_secret")) {
      throw new Error("[SECURITY FATAL] Production startup rejected: Insecure default JWT_REFRESH_SECRET is set.");
    }
    if (result.data.JWT_ACCESS_SECRET === result.data.JWT_REFRESH_SECRET) {
      throw new Error("[SECURITY FATAL] Production startup rejected: JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be distinct.");
    }
    if (result.data.ENCRYPTION_KEY.includes("0123456789abcdef")) {
      throw new Error("[SECURITY FATAL] Production startup rejected: Insecure default ENCRYPTION_KEY is set.");
    }
    if (result.data.COOKIE_SECURE !== true) {
      throw new Error("[SECURITY FATAL] Production startup rejected: COOKIE_SECURE must be true in production.");
    }
    if (result.data.EMAIL_DELIVERY_ENABLED === true) {
      if (!result.data.SMTP_HOST || !result.data.SMTP_USER || !result.data.SMTP_PASS) {
        throw new Error(
          "[SECURITY FATAL] Production startup rejected: EMAIL_DELIVERY_ENABLED is true, but SMTP_HOST, SMTP_USER, or SMTP_PASS is missing."
        );
      }
    }
  }

  // Mandatory project constraint: payment processing must remain disabled
  if (result.data.PAYMENT_ENABLED === true) {
    throw new Error("[SECURITY FATAL] Startup rejected: PAYMENT_ENABLED must remain false in this release.");
  }

  return result.data;
}

export function getEnv(): EnvConfig {
  if (!cachedEnv) {
    cachedEnv = validateEnv();
  }
  return cachedEnv;
}
