import mongoose from "mongoose";
import { logger } from "../infrastructure/logger.js";
import { getEnv } from "./env.js";

export interface MongoConfig {
  uri: string;
  maxPoolSize?: number;
  minPoolSize?: number;
  serverSelectionTimeoutMS?: number;
  socketTimeoutMS?: number;
  autoIndex?: boolean;
}

let isConnecting = false;

/**
 * Connect to MongoDB with connection pooling, replica set awareness,
 * and fail-fast startup behavior.
 *
 * Local Replica Set Quickstart for Development & Transaction Testing:
 * 1. Using Docker:
 *    docker run -d --name mongo-rs -p 27017:27017 mongo:7.0 --replSet rs0
 *    docker exec -it mongo-rs mongosh --eval "rs.initiate()"
 * 2. Set MONGODB_URI=mongodb://localhost:27017/skillhill?replicaSet=rs0
 */
export async function connectMongo(customUri?: string): Promise<typeof mongoose> {
  const env = getEnv();
  const uri = customUri || env.MONGODB_URI;

  if (!uri) {
    const errorMsg = "[FATAL] MONGODB_URI is not configured. Server startup aborted.";
    logger.fatal(errorMsg);
    throw new Error(errorMsg);
  }

  // Already connected
  if (mongoose.connection.readyState === mongoose.ConnectionStates.connected) {
    return mongoose;
  }

  // If connection is in progress, wait
  if (isConnecting) {
    let retries = 0;
    while ((mongoose.connection.readyState as number) !== 1 && retries < 50) {
      await new Promise((resolve) => setTimeout(resolve, 100));
      retries++;
    }
    return mongoose;
  }

  isConnecting = true;

  try {
    const isProduction = env.NODE_ENV === "production";

    // In production, indexes must be explicitly managed via migration scripts,
    // not built on application boot to prevent startup locking.
    mongoose.set("autoIndex", !isProduction);

    // Sanitize URI for logging (hide credentials)
    const sanitizedUri = uri.replace(/\/\/([^:]+):([^@]+)@/, "//***:***@");
    logger.info({ uri: sanitizedUri }, "Connecting to MongoDB...");

    await mongoose.connect(uri, {
      maxPoolSize: 20,
      minPoolSize: 2,
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 45000,
      connectTimeoutMS: 5000,
    });

    isConnecting = false;
    logger.info(
      {
        readyState: mongoose.connection.readyState,
        host: mongoose.connection.host,
        port: mongoose.connection.port,
        name: mongoose.connection.name,
      },
      "MongoDB connected successfully"
    );

    mongoose.connection.on("error", (err) => {
      logger.error({ err }, "MongoDB runtime connection error");
    });

    mongoose.connection.on("disconnected", () => {
      logger.warn("MongoDB connection disconnected");
    });

    return mongoose;
  } catch (error) {
    isConnecting = false;
    const diagnostic =
      "[DATABASE STARTUP FAILURE] Unable to establish MongoDB connection within timeout.\n" +
      "Verify that:\n" +
      "1. MongoDB service is running and accessible at the specified URI.\n" +
      "2. For multi-document transactions, MongoDB is configured as a replica set ('rs.initiate()').\n" +
      "3. Network firewalls allow connections to the configured port.";
    logger.fatal({ err: error }, diagnostic);
    throw new Error(diagnostic);
  }
}

/**
 * Gracefully close the MongoDB connection pool
 */
export async function disconnectMongo(): Promise<void> {
  if (mongoose.connection.readyState !== mongoose.ConnectionStates.disconnected) {
    logger.info("Closing MongoDB connection pool...");
    await mongoose.disconnect();
    logger.info("MongoDB disconnected gracefully");
  }
}

/**
 * Check if the active connection is connected to a replica set (required for transactions)
 */
export async function isReplicaSet(): Promise<boolean> {
  if (mongoose.connection.readyState !== mongoose.ConnectionStates.connected || !mongoose.connection.db) {
    return false;
  }

  try {
    const adminDb = mongoose.connection.db.admin();
    const serverStatus = await adminDb.command({ isMaster: 1 });
    return Boolean(serverStatus.setName || serverStatus.hosts);
  } catch {
    return false;
  }
}

/**
 * Helper to check connection status
 */
export function isMongoConnected(): boolean {
  return mongoose.connection.readyState === mongoose.ConnectionStates.connected;
}

