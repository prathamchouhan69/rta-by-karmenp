import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
const secureEqual = (left, right) => {
  const a = createHmac('sha256', 'karm-compare').update(left).digest();
  const b = createHmac('sha256', 'karm-compare').update(right).digest();
  return timingSafeEqual(a, b);
};

const COOKIE_NAME = 'karm_session';
const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: 'strict',
  maxAge: 60 * 60 * 12 * 1000, // 12 hours
  path: '/'
};

export function readCookieToken(cookieHeader) {
  const raw = String(cookieHeader || '');
  for (const part of raw.split(';')) {
    const trimmed = part.trim();
    if (trimmed.startsWith(`${COOKIE_NAME}=`)) return trimmed.slice(COOKIE_NAME.length + 1).trim();
  }
  return '';
}

export function createAuth({ setupCode, secret, required, appOrigin = 'https://localhost', onRevokeToken, onRevokeAll }) {
  if (required && (!setupCode || !secret)) throw new Error('SETUP_CODE and SESSION_SECRET are required when API authentication is enabled');
  if (required && setupCode.length < 16) throw new Error('SETUP_CODE must contain at least 16 characters');
  if (required && setupCode.startsWith('replace-')) throw new Error('Replace the example SETUP_CODE before enabling authentication');
  if (secret && Buffer.byteLength(secret) < 32) throw new Error('SESSION_SECRET must contain at least 32 bytes');
  if (required && secret.startsWith('replace-')) throw new Error('Replace the example SESSION_SECRET before enabling authentication');

  const isSecureOrigin = appOrigin.startsWith('https://');
  const cookieSameSite = isSecureOrigin ? 'None' : 'Lax';
  const revokedJtis = new Map();
  let revokedBeforeSec = 0;
  let revokeTokenHook = onRevokeToken;
  let revokeAllHook = onRevokeAll;

  const pruneRevoked = (nowSec) => {
    if (revokedJtis.size > 2000) {
      for (const [jti, exp] of revokedJtis) {
        if (exp <= nowSec) revokedJtis.delete(jti);
      }
    }
  };

  const decodeVerifiedClaims = (token) => {
    if (!secret || typeof token !== 'string') return null;
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, payload, signature] = parts;
    const expected = createHmac('sha256', secret).update(`${header}.${payload}`).digest();
    let actual;
    try { actual = Buffer.from(signature, 'base64url'); } catch { return null; }
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
    try {
      const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
      const nowSec = Math.floor(Date.now() / 1000);
      if (claims.sub !== 'owner' || !Number.isInteger(claims.exp) || claims.exp <= nowSec) return null;
      return claims;
    } catch {
      return null;
    }
  };

  return {
    required,
    attachPersistence({ onRevokeToken: nextTokenHook, onRevokeAll: nextAllHook } = {}) {
      if (nextTokenHook) revokeTokenHook = nextTokenHook;
      if (nextAllHook) revokeAllHook = nextAllHook;
    },
    hydrateRevocations({ jtis = [], beforeSec = 0 } = {}) {
      const nowSec = Math.floor(Date.now() / 1000);
      if (Number.isInteger(beforeSec) && beforeSec > revokedBeforeSec) {
        revokedBeforeSec = beforeSec;
      }
      for (const item of jtis) {
        if (item?.jti && Number.isInteger(item.exp) && item.exp > nowSec) {
          revokedJtis.set(item.jti, item.exp);
        }
      }
    },
    authenticateSetupCode(value) {
      return Boolean(setupCode && typeof value === 'string' && secureEqual(value, setupCode));
    },
    issueToken() {
      const now = Math.floor(Date.now() / 1000);
      const header = encode({ alg: 'HS256', typ: 'JWT' });
      const payload = encode({ sub: 'owner', iat: now, exp: now + 60 * 60 * 12, jti: randomBytes(16).toString('hex') });
      const unsigned = `${header}.${payload}`;
      const signature = createHmac('sha256', secret).update(unsigned).digest('base64url');
      return { access_token: `${unsigned}.${signature}`, token_type: 'Bearer', expires_in: 43200 };
    },
    setSessionCookie(c, token) {
      const cookieOptions = { ...COOKIE_OPTIONS, secure: isSecureOrigin, sameSite: cookieSameSite };
      const partitioned = cookieOptions.secure && cookieOptions.sameSite === 'None' ? '; Partitioned' : '';
      c.header('Set-Cookie', `${COOKIE_NAME}=${token}; HttpOnly; ${cookieOptions.secure ? 'Secure; ' : ''}SameSite=${cookieOptions.sameSite}${partitioned}; Max-Age=${cookieOptions.maxAge / 1000}; Path=${cookieOptions.path}`);
    },
    clearSessionCookie(c) {
      const partitioned = isSecureOrigin && cookieSameSite === 'None' ? '; Partitioned' : '';
      c.header('Set-Cookie', `${COOKIE_NAME}=; HttpOnly; ${isSecureOrigin ? 'Secure; ' : ''}SameSite=${cookieSameSite}${partitioned}; Max-Age=0; Path=${COOKIE_OPTIONS.path}`);
    },
    revokeToken(token) {
      const claims = decodeVerifiedClaims(token);
      if (!claims || typeof claims.jti !== 'string') return false;
      const nowSec = Math.floor(Date.now() / 1000);
      revokedJtis.set(claims.jti, claims.exp);
      pruneRevoked(nowSec);
      Promise.resolve(revokeTokenHook?.(claims.jti, claims.exp)).catch(() => {});
      return true;
    },
    revokeAll() {
      const cutoff = Math.floor(Date.now() / 1000) + 1;
      revokedBeforeSec = cutoff;
      revokedJtis.clear();
      Promise.resolve(revokeAllHook?.(cutoff)).catch(() => {});
    },
    verifyToken(token) {
      const claims = decodeVerifiedClaims(token);
      if (!claims) return false;
      if (typeof claims.iat === 'number' && claims.iat < revokedBeforeSec) return false;
      if (typeof claims.jti === 'string' && revokedJtis.has(claims.jti)) return false;
      return true;
    }
  };
}

export function createLoginLimiter({ maxAttempts = Number(process.env.OWNER_LOGIN_MAX_ATTEMPTS || 5), windowMs = 60_000 } = {}) {
  const attempts = new Map();
  const currentFor = (key) => {
    const now = Date.now();
    const previous = attempts.get(key);
    return previous && previous.resetAt > now ? previous : { count: 0, resetAt: now + windowMs };
  };
  const pruneExpired = () => {
    if (attempts.size > 2000) {
      const now = Date.now();
      for (const [candidate, item] of attempts) if (item.resetAt <= now) attempts.delete(candidate);
    }
  };
  return {
    beginAttempt(key) {
      const current = currentFor(key);
      if (current.count >= maxAttempts) return false;
      current.count += 1;
      attempts.set(key, current);
      pruneExpired();
      return true;
    },
    clear(key) {
      attempts.delete(key);
    }
  };
}
