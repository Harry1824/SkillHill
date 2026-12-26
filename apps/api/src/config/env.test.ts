import { describe, it, expect } from "vitest";
import { validateEnv } from "./env.js";

describe("Environment Validation", () => {
  it("provides safe development defaults when no rawEnv is passed", () => {
    const env = validateEnv({});
    expect(env.PORT).toBe(5000);
    expect(env.NODE_ENV).toBe("development");
    expect(env.PAYMENT_ENABLED).toBe(false);
    expect(env.USER_COOKIE_NAME).toBe("sh_user_session");
    expect(env.ADMIN_COOKIE_NAME).toBe("sh_admin_session");
    expect(env.CORS_ORIGINS).toEqual([
      "http://localhost:3000",
      "http://127.0.0.1:3000",
    ]);
  });

  it("parses valid custom environment variables correctly", () => {
    const env = validateEnv({
      PORT: "4000",
      NODE_ENV: "test",
      CORS_ORIGINS: "http://example.com,https://app.skillhill.dev",
      PAYMENT_ENABLED: "false",
    });

    expect(env.PORT).toBe(4000);
    expect(env.NODE_ENV).toBe("test");
    expect(env.CORS_ORIGINS).toEqual([
      "http://example.com",
      "https://app.skillhill.dev",
    ]);
  });

  it("throws validation error on invalid port", () => {
    expect(() =>
      validateEnv({
        PORT: "-1",
      })
    ).toThrow(/Invalid environment configuration/);
  });

  it("rejects production startup if dev default JWT access secret is retained", () => {
    expect(() =>
      validateEnv({
        NODE_ENV: "production",
        JWT_ACCESS_SECRET: "dev_access_secret_only_for_local_development_must_change_in_prod",
      })
    ).toThrow(/SECURITY FATAL.*JWT_ACCESS_SECRET/);
  });

  it("rejects production startup if secrets are identical", () => {
    expect(() =>
      validateEnv({
        NODE_ENV: "production",
        JWT_ACCESS_SECRET: "a_very_long_secure_custom_key_1234567890",
        JWT_REFRESH_SECRET: "a_very_long_secure_custom_key_1234567890",
        COOKIE_SECURE: "true",
        ENCRYPTION_KEY: "fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210",
      })
    ).toThrow(/JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be distinct/);
  });

  it("rejects production startup if default encryption key is retained", () => {
    expect(() =>
      validateEnv({
        NODE_ENV: "production",
        JWT_ACCESS_SECRET: "a_very_long_secure_custom_access_key_1234567890",
        JWT_REFRESH_SECRET: "a_very_long_secure_custom_refresh_key_1234567890",
        COOKIE_SECURE: "true",
      })
    ).toThrow(/Insecure default ENCRYPTION_KEY/);
  });

  it("rejects production startup if COOKIE_SECURE is false", () => {
    expect(() =>
      validateEnv({
        NODE_ENV: "production",
        JWT_ACCESS_SECRET: "a_very_long_secure_custom_access_key_1234567890",
        JWT_REFRESH_SECRET: "a_very_long_secure_custom_refresh_key_1234567890",
        ENCRYPTION_KEY: "fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210",
        COOKIE_SECURE: "false",
      })
    ).toThrow(/COOKIE_SECURE must be true/);
  });

  it("strictly rejects startup if PAYMENT_ENABLED is true", () => {
    expect(() =>
      validateEnv({
        PAYMENT_ENABLED: "true",
      })
    ).toThrow(/PAYMENT_ENABLED must remain false/);
  });

  it("accepts production when secure 32+ character secrets, valid encryption key, and secure cookies are supplied", () => {
    const env = validateEnv({
      NODE_ENV: "production",
      JWT_ACCESS_SECRET: "a_very_long_secure_custom_production_key_1234567890",
      JWT_REFRESH_SECRET: "another_different_secure_custom_refresh_key_1234567890",
      ENCRYPTION_KEY: "fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210",
      COOKIE_SECURE: "true",
    });
    expect(env.NODE_ENV).toBe("production");
    expect(env.COOKIE_SECURE).toBe(true);
  });

  it("rejects production startup if EMAIL_DELIVERY_ENABLED is true but SMTP credentials are missing", () => {
    expect(() =>
      validateEnv({
        NODE_ENV: "production",
        JWT_ACCESS_SECRET: "a_very_long_secure_custom_production_key_1234567890",
        JWT_REFRESH_SECRET: "another_different_secure_custom_refresh_key_1234567890",
        ENCRYPTION_KEY: "fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210",
        COOKIE_SECURE: "true",
        EMAIL_DELIVERY_ENABLED: "true",
      })
    ).toThrow(/EMAIL_DELIVERY_ENABLED is true, but SMTP_HOST, SMTP_USER, or SMTP_PASS is missing/);
  });

  it("accepts production startup with EMAIL_DELIVERY_ENABLED and full SMTP configuration", () => {
    const env = validateEnv({
      NODE_ENV: "production",
      JWT_ACCESS_SECRET: "a_very_long_secure_custom_production_key_1234567890",
      JWT_REFRESH_SECRET: "another_different_secure_custom_refresh_key_1234567890",
      ENCRYPTION_KEY: "fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210",
      COOKIE_SECURE: "true",
      EMAIL_DELIVERY_ENABLED: "true",
      SMTP_HOST: "smtp.sendgrid.net",
      SMTP_PORT: "587",
      SMTP_USER: "apikey",
      SMTP_PASS: "secret_api_key_12345",
      SMTP_FROM: "SkillHill Security <no-reply@skillhill.dev>",
    });

    expect(env.EMAIL_DELIVERY_ENABLED).toBe(true);
    expect(env.SMTP_HOST).toBe("smtp.sendgrid.net");
    expect(env.SMTP_PORT).toBe(587);
  });
});
