import type { AdminRole } from '../src/types';
import type { WorkerEnv } from './types';

const TOKEN_TTL_MS = 1000 * 60 * 60 * 24; // 24 hours
const PBKDF2_ITERATIONS = 100000;

export interface AdminSessionPayload {
  userId: string;
  username: string;
  displayName: string;
  role: AdminRole;
  exp: number;
}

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

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function fromHex(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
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

export async function hashPassword(
  password: string
): Promise<{ hash: string; salt: string }> {
  const saltBytes = crypto.getRandomValues(new Uint8Array(16));
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derived = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: saltBytes, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    keyMaterial,
    256
  );
  return {
    hash: toHex(new Uint8Array(derived)),
    salt: toHex(saltBytes),
  };
}

export async function verifyPassword(
  password: string,
  expectedHashHex: string,
  saltHex: string
): Promise<boolean> {
  try {
    const saltBytes = fromHex(saltHex);
    const expectedBytes = fromHex(expectedHashHex);
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(password),
      'PBKDF2',
      false,
      ['deriveBits']
    );
    const derived = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt: saltBytes, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
      keyMaterial,
      256
    );
    return constantTimeEqual(new Uint8Array(derived), expectedBytes);
  } catch {
    return false;
  }
}

export function getAdminPasscode(env: WorkerEnv): string | null {
  if (env.ADMIN_PASSCODE && env.ADMIN_PASSCODE.trim().length > 0) {
    return env.ADMIN_PASSCODE.trim();
  }
  if (env.APP_ENV === 'development') {
    return 'k5pta';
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

export async function createAdminToken(
  user: Omit<AdminSessionPayload, 'exp'>,
  env: WorkerEnv
): Promise<string | null> {
  const secret = getSigningSecret(env);
  if (!secret) return null;

  const payload: AdminSessionPayload = {
    ...user,
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const payloadB64 = toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const sigBytes = await signPayload(payloadB64, secret);
  return `${payloadB64}.${toBase64Url(sigBytes)}`;
}

export async function verifyAdminToken(
  token: string | undefined,
  env: WorkerEnv
): Promise<AdminSessionPayload | null> {
  if (!token) return null;
  const secret = getSigningSecret(env);
  if (!secret) return null;

  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;

  try {
    const expectedSig = await signPayload(payloadB64, secret);
    const providedSig = fromBase64Url(sigB64);
    if (!constantTimeEqual(expectedSig, providedSig)) return null;

    const payloadJson = new TextDecoder().decode(fromBase64Url(payloadB64));
    const payload = JSON.parse(payloadJson) as Partial<AdminSessionPayload>;
    if (
      typeof payload.userId === 'string' &&
      typeof payload.username === 'string' &&
      typeof payload.displayName === 'string' &&
      typeof payload.role === 'string' &&
      typeof payload.exp === 'number' &&
      payload.exp > Date.now()
    ) {
      return payload as AdminSessionPayload;
    }
    return null;
  } catch {
    return null;
  }
}

export function extractBearerToken(authHeader: string | undefined): string | undefined {
  if (!authHeader) return undefined;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim();
}
