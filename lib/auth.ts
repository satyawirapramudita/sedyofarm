import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import { getDb } from './db';

const COOKIE_NAME = 'banyurejo_session';
const PLACEHOLDER_SECRETS = new Set([
  'local-development-only-change-this-secret-please',
  'replace-with-random-64-hex-characters',
]);

function secret() {
  const value = process.env.JWT_SECRET?.trim();
  if (!value || value.length < 32 || PLACEHOLDER_SECRETS.has(value)) {
    throw new Error('JWT_SECRET must be set to a strong random value (at least 32 characters).');
  }
  return new TextEncoder().encode(value);
}

export type SessionUser = {
  id: string;
  email: string;
  displayName: string;
  role: string;
  accountStatus: string;
  partnerGroupId: string | null;
};

export async function createSession(user: SessionUser) {
  const db = getDb();
  const tvRow = (await db.prepare(`SELECT token_version FROM users WHERE id=?`).get(user.id)) as
    | { token_version?: number }
    | undefined;
  const tokenVersion = Number(tvRow?.token_version || 1);

  const token = await new SignJWT({ ...user, tv: tokenVersion })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(secret());
  const jar = await cookies();
  jar.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function revokeUserSessions(userId: string) {
  await getDb()
    .prepare(`UPDATE users SET token_version = COALESCE(token_version, 1) + 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?`)
    .run(userId);
}

export async function clearSession() {
  try {
    const current = await readSession(true);
    if (current?.id) {
      await revokeUserSessions(current.id);
    }
  } catch {
    // Always clear cookie even if token is already invalid
  }
  const jar = await cookies();
  jar.set(COOKIE_NAME, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
}

async function readSession(allowPending = false): Promise<SessionUser | null> {
  const jar = await cookies();
  const token = jar.get(COOKIE_NAME)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    if (!payload.id || typeof payload.id !== 'string') return null;
    const db = getDb();
    const row = (await db
      .prepare(`SELECT id,email,display_name,role,account_status,partner_group_id,token_version FROM users WHERE id=?`)
      .get(payload.id)) as any;
    if (
      !row ||
      (row.account_status !== 'active' &&
        !(allowPending && row.account_status === 'pending' && row.role === 'pending_seller'))
    ) {
      return null;
    }
    const dbTokenVersion = Number(row.token_version || 1);
    const jwtTokenVersion = typeof payload.tv === 'number' ? payload.tv : 0;
    if (jwtTokenVersion !== dbTokenVersion) {
      return null;
    }
    return {
      id: row.id,
      email: row.email,
      displayName: row.display_name,
      role: row.role,
      accountStatus: row.account_status,
      partnerGroupId: row.partner_group_id,
    };
  } catch {
    return null;
  }
}

export async function getSession() {
  return readSession(false);
}

export async function getOnboardingSession() {
  return readSession(true);
}

export async function requireRole(roles: string[]) {
  const user = await getSession();
  if (!user || !roles.includes(user.role)) return null;
  return user;
}
