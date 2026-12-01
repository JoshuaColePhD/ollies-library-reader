import { createHmac } from 'node:crypto';
import { localDevelopment, reserveLocal } from './local-service-limit';
import { redisConfig } from './redis-config';

// A shared, atomic limit works across server instances. No raw IPs are stored.
// Production fails closed if absent/unavailable. Loopback development can use
// a bounded process-local bucket when no Redis configuration was supplied.
const reserve = `
local user = tonumber(redis.call('GET', KEYS[1]) or '0')
local total = tonumber(redis.call('GET', KEYS[2]) or '0')
if user >= tonumber(ARGV[1]) or total >= tonumber(ARGV[2]) then return 0 end
redis.call('INCR', KEYS[1]); redis.call('EXPIRE', KEYS[1], 660)
redis.call('INCR', KEYS[2]); redis.call('EXPIRE', KEYS[2], 90000)
return 1`;

export async function reserveServiceRequest(request: Request, service: 'tutor' | 'voice', windowLimit: number, dailyLimit: number): Promise<boolean> {
  const { url, token } = redisConfig();
  const salt = process.env.TUTOR_RATE_LIMIT_SECRET;
  if (!url && !token && !salt && localDevelopment(request)) return reserveLocal(service, windowLimit, dailyLimit);
  if (!url || !token || !salt || !url.startsWith('https://')) return false;
  // Vercel supplies this header. Outside Vercel, use a shared local bucket.
  const ip = process.env.VERCEL ? request.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown' : 'local';
  const identity = createHmac('sha256', salt).update(ip).digest('hex').slice(0, 32);
  const now = Date.now();
  const namespace = process.env.TUTOR_LIMIT_NAMESPACE || 'ollies-library';
  dailyLimit = Math.min(10000, Math.max(1, dailyLimit));
  try {
    const response = await fetch(url, {
      method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(['EVAL', reserve, 2, `${namespace}:${service}:${identity}:${Math.floor(now / 600000)}`, `${namespace}:${service}:day:${Math.floor(now / 86400000)}`, windowLimit, dailyLimit]),
      cache: 'no-store', signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) return false;
    const data = await response.json();
    return data.result === 1;
  } catch { return false; }
}
export const reserveTutorRequest = (request: Request) => reserveServiceRequest(request, 'tutor', 20, Number(process.env.TUTOR_DAILY_REQUEST_LIMIT) || 500);
export const reserveVoiceRequest = (request: Request) => reserveServiceRequest(request, 'voice', 5, Number(process.env.VOICE_DAILY_SESSION_LIMIT) || 20);
