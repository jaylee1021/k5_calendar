import type { WorkerEnv } from './types';

const TOKEN_TTL_MS = 1000 * 60 * 60 * 24; // 24 hours

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

export function getAdminPasscode(env: WorkerEnv): string | null {
  if (env.ADMIN_PASSCODE && env.ADMIN_PASSCODE.trim().length > 0) {
    return env.ADMIN_PASSCODE.trim();
  }
  if (env.APP_ENV === 'development') {
    return 'tcpc-admin';
  }
  return null;
}

function getSigningSecret(env: WorkerEnv): string | null {
  if (env.SESSION_SECRET && env.SESSION_SECRET.trim().length > 0) {
    return env.SESSION_SECRET.trim();
  }
  return getAdminPasscode(env);
}

async function signPayload(payloadB64: string, secret: string): Promise<Uint8Array> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(payloadB64));
  return new Uint8Array(sig);
}

export async function createAdminToken(env: WorkerEnv): Promise<string | null> {
  const secret = getSigningSecret(env);
  if (!secret) return null;

  const payload = JSON.stringify({
    role: 'admin',
    exp: Date.now() + TOKEN_TTL_MS,
  });
  const payloadB64 = toBase64Url(new TextEncoder().encode(payload));
  const sigBytes = await signPayload(payloadB64, secret);
  return `${payloadB64}.${toBase64Url(sigBytes)}`;
}

export async function verifyAdminToken(
  token: string | undefined,
  env: WorkerEnv
): Promise<boolean> {
  if (!token) return false;
  const secret = getSigningSecret(env);
  if (!secret) return false;

  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payloadB64, sigB64] = parts;

  try {
    const expectedSig = await signPayload(payloadB64, secret);
    const providedSig = fromBase64Url(sigB64);
    if (!constantTimeEqual(expectedSig, providedSig)) return false;

    const payloadJson = new TextDecoder().decode(fromBase64Url(payloadB64));
    const payload = JSON.parse(payloadJson) as { role?: string; exp?: number };
    return payload.role === 'admin' && typeof payload.exp === 'number' && payload.exp > Date.now();
  } catch {
    return false;
  }
}

export function extractBearerToken(authHeader: string | undefined): string | undefined {
  if (!authHeader) return undefined;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim();
}

