import redis from "../config/redis.js";

const VERSION_KEY_PREFIX = "cache:ver:";

/**
 * Returns the current integer version for a cache namespace.
 * Incrementing the version invalidates all keys in that namespace in O(1).
 */
export const getNamespaceVersion = async (namespace) => {
  if (!redis) return "0";
  try {
    const version = await redis.get(`${VERSION_KEY_PREFIX}${namespace}`);
    return version !== null && version !== undefined ? String(version) : "0";
  } catch (err) {
    console.warn(`Redis getNamespaceVersion(${namespace}) failed:`, err.message);
    return "0";
  }
};

/**
 * Atomically bumps the version of one or more cache namespaces so all
 * previously cached responses under those namespaces become stale immediately.
 */
export const invalidateNamespaces = async (...namespaces) => {
  if (!redis || namespaces.length === 0) return;
  const unique = [...new Set(namespaces.filter(Boolean))];
  try {
    await Promise.all(
      unique.map((ns) => redis.incr(`${VERSION_KEY_PREFIX}${ns}`))
    );
  } catch (err) {
    console.warn("Redis invalidateNamespaces failed:", err.message);
  }
};

/**
 * Builds a deterministic Redis key from namespace, version, path, query, and scope.
 */
export const buildCacheKey = async (namespace, req, scope = "public") => {
  const version = await getNamespaceVersion(namespace);
  const sortedParams = Object.keys(req.query || {})
    .sort()
    .map((k) => `${k}=${String(req.query[k])}`)
    .join("&");
  const path = req.path || "/";
  return `cache:${namespace}:v${version}:${scope}:${path}${sortedParams ? `?${sortedParams}` : ""}`;
};

export const getCached = async (key) => {
  if (!redis) return null;
  try {
    return await redis.get(key);
  } catch (err) {
    console.warn(`Redis get(${key}) failed:`, err.message);
    return null;
  }
};

export const setCached = async (key, value, ttlSeconds = 300) => {
  if (!redis) return;
  try {
    await redis.set(key, value, { ex: ttlSeconds });
  } catch (err) {
    console.warn(`Redis set(${key}) failed:`, err.message);
  }
};
