// Vercel's native Upstash integration supplies KV_*; direct Upstash uses UPSTASH_*.
// Never combine credentials from two independently configured databases.
export function redisConfig(env: Record<string, string | undefined> = process.env) {
  const direct = env.UPSTASH_REDIS_REST_URL || env.UPSTASH_REDIS_REST_TOKEN;
  return direct
    ? { url: env.UPSTASH_REDIS_REST_URL, token: env.UPSTASH_REDIS_REST_TOKEN }
    : { url: env.KV_REST_API_URL, token: env.KV_REST_API_TOKEN };
}
