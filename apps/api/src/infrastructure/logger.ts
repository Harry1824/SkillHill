import pino from "pino";
import { getEnv } from "../config/env.js";

const env = getEnv();

export const logger = pino({
  level: env.NODE_ENV === "test" ? "silent" : env.NODE_ENV === "production" ? "info" : "debug",
  redact: {
    paths: [
      "req.headers.authorization",
      "req.headers.cookie",
      "req.headers['set-cookie']",
      "req.body.password",
      "req.body.currentPassword",
      "req.body.newPassword",
      "req.body.adminPassword",
      "req.body.refreshToken",
      "req.body.accessToken",
      "req.body.token",
      "req.body.panNumber",
      "req.body.bankAccountNumber",
      "req.body.upiId",
      "password",
      "adminPassword",
      "refreshToken",
      "accessToken",
      "token",
      "secret",
      "key",
      "encryptionKey",
      "*.password",
      "*.secret",
      "*.token",
      "*.key",
    ],
    censor: "[REDACTED]",
  },
  timestamp: pino.stdTimeFunctions.isoTime,
  transport:
    env.NODE_ENV === "development"
      ? {
          target: "pino-pretty",
          options: {
            colorize: true,
            translateTime: "HH:MM:ss Z",
            ignore: "pid,hostname",
          },
        }
      : undefined,
});
