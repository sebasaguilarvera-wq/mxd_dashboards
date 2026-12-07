// Token de Google con la cuenta de servicio (JWT firmado aquí mismo) para cualquier alcance (scope).
// Variable en Vercel: GA4_SERVICE_ACCOUNT_JSON (JSON o base64). La misma cuenta lee GA4, Search Console y Merchant Center.
import crypto from 'node:crypto';

export async function googleToken(scope) {
  let raw = (process.env.GA4_SERVICE_ACCOUNT_JSON || '').trim();
  if (!raw.startsWith('{')) raw = Buffer.from(raw, 'base64').toString('utf8');
  const sa = JSON.parse(raw);
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const body = b64({ alg: 'RS256', typ: 'JWT' }) + '.' + b64({ iss: sa.client_email, scope, aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 });
  const jwt = body + '.' + crypto.createSign('RSA-SHA256').update(body).sign(sa.private_key, 'base64url');
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt }),
  }).then((r) => r.json());
  if (!r.access_token) throw new Error('Google no entregó token');
  return r.access_token;
}
