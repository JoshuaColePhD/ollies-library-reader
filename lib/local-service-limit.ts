// A bounded development convenience, never a substitute for production Redis.
export function localDevelopment(request: Request) {
  return process.env.NODE_ENV === 'development' && !process.env.VERCEL
    && ['localhost', '127.0.0.1', '[::1]'].includes(new URL(request.url).hostname);
}
type Bucket = { window: number; day: number; windowCount: number; dayCount: number };
const state = globalThis as typeof globalThis & { ollieLocalLimits?: Map<string, Bucket> };
export function reserveLocal(service: string, windowLimit: number, dailyLimit: number, now = Date.now()) {
  const buckets = state.ollieLocalLimits ??= new Map();
  const window = Math.floor(now / 600000), day = Math.floor(now / 86400000);
  const bucket = buckets.get(service) ?? { window, day, windowCount: 0, dayCount: 0 };
  if (bucket.window !== window) { bucket.window = window; bucket.windowCount = 0; }
  if (bucket.day !== day) { bucket.day = day; bucket.dayCount = 0; }
  buckets.set(service, bucket);
  if (bucket.windowCount >= windowLimit || bucket.dayCount >= Math.min(10000, Math.max(1, dailyLimit))) return false;
  bucket.windowCount++; bucket.dayCount++;
  return true;
}
