import { Redis } from "@upstash/redis";
import dotenv from "dotenv";

dotenv.config();

const url = process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.UPSTASH_REDIS_REST_TOKEN;

if (!url || !token) {
  console.warn("⚠️ Upstash Redis configuration is missing (Redis disabled):", {
    UPSTASH_REDIS_REST_URL: url ? "LOADED" : "MISSING",
    UPSTASH_REDIS_REST_TOKEN: token ? "LOADED" : "MISSING",
  });
}

/**
 * Shared Upstash Redis REST client, or `null` when env vars are not set.
 */
const redis = url && token ? new Redis({ url, token }) : null;

export default redis;
