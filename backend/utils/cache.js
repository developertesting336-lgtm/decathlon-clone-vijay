import redis from "../config/redis.js";

const VERSION_KEY_PREFIX = "cache:ver:";
const L1_MAX_ENTRIES = 500;
const L1_MAX_TTL_MS = 60 * 1000;
const VERSION_CACHE_TTL_MS = 10 * 1000;

const l1Cache = new Map();
const versionCache = new Map();

const setL1 = (key, value, ttlMs = L1_MAX_TTL_MS) => {
  if (l1Cache.size >= L1_MAX_ENTRIES && !l1Cache.has(key)) {
    const oldestKey = l1Cache.keys().next().value;
    if (oldestKey !== undefined) l1Cache.delete(oldestKey);
  }
  l1Cache.set(key, {
    value,
    expiresAt: Date.now() + Math.min(ttlMs, L1_MAX_TTL_MS),
  });
};

const getL1 = (key) => {
  const entry = l1Cache.get(key);
  if (!entry) return undefined;
  if (Date.now() > entry.expiresAt) {
    l1Cache.delete(key);
    return undefined;
  }
  return entry.value;
};

/**
 * Returns the current integer version for a cache namespace.
 * Uses a short-lived local version cache to avoid extra Redis round-trips.
 */
export const getNamespaceVersion = async (namespace) => {
  if (!redis) return "0";

  const cachedVer = versionCache.get(namespace);
  if (cachedVer && Date.now() <= cachedVer.expiresAt) {
    return cachedVer.version;
  }

  try {
    const version = await redis.get(`${VERSION_KEY_PREFIX}${namespace}`);
    const resolved =
      version !== null && version !== undefined ? String(version) : "0";
    versionCache.set(namespace, {
      version: resolved,
      expiresAt: Date.now() + VERSION_CACHE_TTL_MS,
    });
    return resolved;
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
  if (namespaces.length === 0) return;
  const unique = [...new Set(namespaces.filter(Boolean))];

  for (const ns of unique) {
    versionCache.delete(ns);
    const prefix = `cache:${ns}:`;
    for (const key of l1Cache.keys()) {
      if (key.startsWith(prefix)) {
        l1Cache.delete(key);
      }
    }
  }

  if (!redis) return;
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
  const localHit = getL1(key);
  if (localHit !== undefined) {
    return localHit;
  }

  if (!redis) return null;
  try {
    const remoteVal = await redis.get(key);
    if (remoteVal !== null && remoteVal !== undefined) {
      setL1(key, remoteVal, L1_MAX_TTL_MS);
    }
    return remoteVal;
  } catch (err) {
    console.warn(`Redis get(${key}) failed:`, err.message);
    return null;
  }
};

export const setCached = async (key, value, ttlSeconds = 300) => {
  setL1(key, value, ttlSeconds * 1000);
  if (!redis) return;
  try {
    await redis.set(key, value, { ex: ttlSeconds });
  } catch (err) {
    console.warn(`Redis set(${key}) failed:`, err.message);
  }
};
