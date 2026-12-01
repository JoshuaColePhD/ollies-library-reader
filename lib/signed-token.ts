// HMAC-signed, expiring payloads. Used for server-only voice hangup leases.
const enc = new TextEncoder();
const encode = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const decode = (value: string) => Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const importKey = (secret: string, use: 'sign' | 'verify') => crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [use]);

export async function signToken(payload: Record<string, unknown>, secret: string) {
  const body = encode(enc.encode(JSON.stringify(payload)));
  return `${body}.${encode(new Uint8Array(await crypto.subtle.sign('HMAC', await importKey(secret, 'sign'), enc.encode(body))))}`;
}
export async function verifyToken(token: string, scope: string, secret: string): Promise<Record<string, unknown> | null> {
  try {
    if (token.length > 2048) return null;
    const [body, signature, extra] = token.split('.');
    if (extra || !body || !signature) return null;
    if (!await crypto.subtle.verify('HMAC', await importKey(secret, 'verify'), decode(signature), enc.encode(body))) return null;
    const value = JSON.parse(new TextDecoder().decode(decode(body)));
    return value.scope === scope && typeof value.exp === 'number' && value.exp > Date.now() ? value : null;
  } catch { return null; }
}
