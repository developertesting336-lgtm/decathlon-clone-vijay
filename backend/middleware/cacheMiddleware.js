import redis from "../config/redis.js";
import { isRequestAdmin } from "./authMiddleware.js";
import {
  buildCacheKey,
  getCached,
  invalidateNamespaces,
  setCached,
} from "../utils/cache.js";

/**
 * Caches successful GET responses in Upstash Redis for `ttlSeconds`.
 * Sets `X-Cache: HIT` or `X-Cache: MISS` so cache behavior is observable.
 *
 * @param {string} namespace - Cache namespace (e.g. "products", "categories", "banners", "offers")
 * @param {number} ttlSeconds - Expiration time in seconds (default 300)
 * @param {{ varyByAdmin?: boolean }} options
 */
export const cacheResponse = (
  namespace,
  ttlSeconds = 300,
  { varyByAdmin = false } = {}
) => {
  return async (req, res, next) => {
    if (req.method !== "GET" || !redis || req.query?.noCache === "1") {
      return next();
    }

    const scope = varyByAdmin && isRequestAdmin(req) ? "admin" : "public";
    if (scope === "public" && !req.headers?.authorization) {
      const maxAge = Math.min(30, ttlSeconds);
      res.setHeader(
        "Cache-Control",
        `public, max-age=${maxAge}, s-maxage=${ttlSeconds}, stale-while-revalidate=60`
      );
    } else {
      res.setHeader("Cache-Control", "private, no-store");
    }
    if (varyByAdmin) {
      res.setHeader("Vary", "Authorization");
    }

    const key = await buildCacheKey(namespace, req, scope);

    const cached = await getCached(key);
    if (cached !== null && cached !== undefined) {
      res.setHeader("X-Cache", "HIT");
      return res.status(200).json(cached);
    }

    res.setHeader("X-Cache", "MISS");
    const originalJson = res.json.bind(res);
    res.json = (body) => {
      if (res.statusCode >= 200 && res.statusCode < 300 && body !== undefined) {
        setCached(key, body, ttlSeconds).catch(() => {});
      }
      return originalJson(body);
    };

    return next();
  };
};

/**
 * Invalidates one or more cache namespaces after a successful mutation response.
 * Awaits invalidation before sending the response so immediate follow-up reads see fresh data.
 */
export const invalidateCacheOnSuccess = (...namespaces) => {
  return (req, res, next) => {
    if (!redis || namespaces.length === 0) {
      return next();
    }

    const originalJson = res.json.bind(res);
    res.json = async (body) => {
      if (res.statusCode >= 200 && res.statusCode < 400) {
        await invalidateNamespaces(...namespaces);
      }
      return originalJson(body);
    };

    return next();
  };
};
