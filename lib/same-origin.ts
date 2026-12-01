export function sameOrigin(request: Request) {
  const origin = request.headers.get('origin');
  if (!origin) return request.headers.get('sec-fetch-site') !== 'cross-site';
  try { return new URL(origin).origin === new URL(request.url).origin || new URL(origin).host === request.headers.get('host'); } catch { return false; }
}
