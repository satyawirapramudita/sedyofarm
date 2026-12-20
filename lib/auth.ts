import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import { getDb } from './db';

const COOKIE_NAME = 'banyurejo_session';
const DEV_FALLBACK_SECRET = 'local-development-only-change-this-secret-please';

function secret() {
  const value = process.env.JWT_SECRET;
  if (!value || value === DEV_FALLBACK_SECRET) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('JWT_SECRET must be set to a strong random value in production.');
    }
    return new TextEncoder().encode(DEV_FALLBACK_SECRET);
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
  const token = await new SignJWT(user)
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

export async function clearSession() {
  const jar = await cookies();
  jar.set(COOKIE_NAME, '', { httpOnly: true, path: '/', maxAge: 0 });
}

async function readSession(allowPending = false): Promise<SessionUser | null> {
  const jar = await cookies();
  const token = jar.get(COOKIE_NAME)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    if (!payload.id || typeof payload.id !== 'string') return null;
    const db = getDb();
    const row = await db
      .prepare(`SELECT id,email,display_name,role,account_status,partner_group_id FROM users WHERE id=?`)
      .get(payload.id);
    if (
      !row ||
      (row.account_status !== 'active' &&
        !(allowPending && row.account_status === 'pending' && row.role === 'pending_seller'))
    ) {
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
