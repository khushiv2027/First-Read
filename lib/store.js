// Upstash Redis wrapper with an in-memory fallback, so the app still runs before Redis is connected.
import { Redis } from '@upstash/redis';

const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const redis = url && token ? new Redis({ url, token }) : null;

const mem = globalThis.__frMem || (globalThis.__frMem = new Map());

export const hasRedis = () => !!redis;

export async function get(key) {
  try {
    if (redis) return await redis.get(key);
    const v = mem.get(key);
    if (!v) return null;
    if (v.exp && v.exp < Date.now()) { mem.delete(key); return null; }
    return v.val;
  } catch { return null; }
}

export async function set(key, val, ttlSeconds) {
  try {
    if (redis) return ttlSeconds ? await redis.set(key, val, { ex: ttlSeconds }) : await redis.set(key, val);
    mem.set(key, { val, exp: ttlSeconds ? Date.now() + ttlSeconds * 1000 : 0 });
  } catch { /* best effort */ }
}

export async function incr(key, ttlSeconds) {
  try {
    if (redis) {
      const n = await redis.incr(key);
      if (n === 1 && ttlSeconds) await redis.expire(key, ttlSeconds);
      return n;
    }
    const cur = (await get(key)) || 0;
    await set(key, cur + 1, ttlSeconds);
    return cur + 1;
  } catch { return 0; }
}

export async function pushLog(key, entry, max = 2000) {
  try {
    if (redis) { await redis.lpush(key, JSON.stringify(entry)); await redis.ltrim(key, 0, max - 1); return; }
    const list = mem.get(key)?.val || [];
    list.unshift(JSON.stringify(entry));
    mem.set(key, { val: list.slice(0, max), exp: 0 });
  } catch { /* best effort */ }
}

export async function readLog(key, n = 50) {
  try {
    if (redis) {
      const rows = await redis.lrange(key, 0, n - 1);
      return rows.map(r => (typeof r === 'string' ? JSON.parse(r) : r));
    }
    return (mem.get(key)?.val || []).slice(0, n).map(r => JSON.parse(r));
  } catch { return []; }
}

export const today = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10); // IST date
