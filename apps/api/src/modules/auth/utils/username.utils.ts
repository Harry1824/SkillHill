import crypto from "crypto";
import mongoose from "mongoose";
import { User } from "../models/user.model.js";

/**
 * Checks whether a candidate username is already taken.
 * If not connected to MongoDB (e.g. in unit tests), safely returns false.
 */
async function isUsernameTaken(candidate: string): Promise<boolean> {
  try {
    if (mongoose.connection.readyState !== 1) {
      // Disconnected / mock environment: avoid Mongoose operation buffering
      return false;
    }

    const query: any = User.findOne({ username: new RegExp(`^${candidate}$`, "i") });
    if (!query) return false;

    let res: any;
    if (typeof query.lean === "function") {
      const leanQuery = query.lean();
      res = typeof leanQuery?.exec === "function" ? await leanQuery.exec() : await leanQuery;
    } else if (typeof query.read === "function") {
      const readQuery = query.read("primary");
      res = typeof readQuery?.exec === "function" ? await readQuery.exec() : await readQuery;
    } else if (typeof query.exec === "function") {
      res = await query.exec();
    } else {
      res = await query;
    }

    return Boolean(res);
  } catch {
    return false;
  }
}

/**
 * Sanitizes and generates a platform-compliant, unique username.
 * Rules:
 * - 3 to 30 characters
 * - Only letters, numbers, and underscores ([a-zA-Z0-9_])
 * - Normalized from candidate base (spaces/dashes replaced with underscores)
 * - Safe suffix generation on collisions
 */
export async function generateUniqueUsername(candidateBase: string): Promise<string> {
  let base = candidateBase
    .trim()
    .replace(/[^a-zA-Z0-9_]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "");

  if (base.length < 3) {
    base = `player_${base}`.replace(/_+$/, "");
  }
  if (base.length > 22) {
    base = base.slice(0, 22).replace(/_+$/, "");
  }
  if (base.length < 3) {
    base = "player";
  }

  // 1. Check if candidate base is available
  let candidate = base;
  if (!(await isUsernameTaken(candidate))) {
    return candidate;
  }

  // 2. Try incrementing numbered suffixes (_1 to _10)
  for (let i = 1; i <= 10; i++) {
    candidate = `${base.slice(0, 27)}_${i}`;
    if (!(await isUsernameTaken(candidate))) {
      return candidate;
    }
  }

  // 3. Try random hex suffix (collision-resistant)
  for (let attempt = 0; attempt < 5; attempt++) {
    const suffix = crypto.randomBytes(3).toString("hex"); // 6 hex characters
    candidate = `${base.slice(0, 23)}_${suffix}`;
    if (!(await isUsernameTaken(candidate))) {
      return candidate;
    }
  }

  // 4. Fallback: random unique player username
  return `player_${crypto.randomBytes(6).toString("hex")}`;
}
