import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { and, eq, gt, sql } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { hashSessionToken } from '../lib/password.ts';
import { db } from '../db/index.ts';
import { userSessions, users } from '../db/schema.ts';

export type AppRole = 'SUPER_ADMIN' | 'ADMIN_TU' | 'KEPALA_SEKOLAH';

export interface AppUser {
  id: number;
  uid: string | null;
  username: string | null;
  email: string;
  name: string;
  role: AppRole;
  phone: string;
  department: string;
  isActive: boolean;
  hasPassword: boolean;
  lastLoginAt: string | null;
}

export interface AuthRequest extends Request {
  firebaseUser?: DecodedIdToken;
  appUser?: AppUser;
  sessionTokenHash?: string;
}

const OWNER_EMAIL = 'sultankamile@gmail.com';

export function sanitizeUser(row: typeof users.$inferSelect): AppUser {
  return {
    id: row.id,
    uid: row.uid,
    username: row.username ?? null,
    email: row.email,
    name: row.name,
    role: row.role as AppRole,
    phone: row.phone,
    department: row.department,
    isActive: row.isActive,
    hasPassword: Boolean(row.passwordHash),
    lastLoginAt: row.lastLoginAt ? row.lastLoginAt.toISOString() : null,
  };
}

async function syncAndResolveGoogleUser(decoded: DecodedIdToken): Promise<AppUser | null> {
  const email = (decoded.email ?? '').trim().toLowerCase();
  if (!email) return null;

  // 1. Check by Firebase UID
  const byUid = await db.select().from(users).where(eq(users.uid, decoded.uid)).limit(1);
  if (byUid.length > 0) {
    return sanitizeUser(byUid[0]);
  }

  // 2. Check by pre-invited email
  const byEmail = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (byEmail.length > 0) {
    const existing = byEmail[0];
    const [updated] = await db
      .update(users)
      .set({
        uid: decoded.uid,
        name: existing.name || decoded.name || email.split('@')[0],
        updatedAt: new Date(),
      })
      .where(eq(users.id, existing.id))
      .returning();

    return sanitizeUser(updated);
  }

  // 3. Auto-provision OWNER_EMAIL or first account if no SUPER_ADMIN exists yet
  const superAdminCountRes = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(users)
    .where(eq(users.role, 'SUPER_ADMIN'));
  const hasSuperAdmin = (superAdminCountRes[0]?.count ?? 0) > 0;

  if (email === OWNER_EMAIL || !hasSuperAdmin) {
    const [created] = await db
      .insert(users)
      .values({
        uid: decoded.uid,
        email,
        name: decoded.name || email.split('@')[0],
        role: 'SUPER_ADMIN',
        department: 'Pimpinan & Sistem',
        isActive: true,
      })
      .onConflictDoUpdate({
        target: users.email,
        set: { uid: decoded.uid, updatedAt: new Date() },
      })
      .returning();

    return sanitizeUser(created);
  }

  return null;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Akses ditolak: Silakan login terlebih dahulu.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Akses ditolak: Token autentikasi kosong.' });
    return;
  }

  try {
    // Path 1: Custom username/password opaque session token
    if (token.startsWith('lqbs_')) {
      const tokenHash = hashSessionToken(token);
      const rows = await db
        .select({ user: users, session: userSessions })
        .from(userSessions)
        .innerJoin(users, eq(userSessions.userId, users.id))
        .where(and(eq(userSessions.tokenHash, tokenHash), gt(userSessions.expiresAt, new Date())))
        .limit(1);

      if (rows.length === 0) {
        res.status(401).json({ error: 'Sesi login tidak valid atau telah berakhir. Silakan login kembali.' });
        return;
      }

      const appUser = sanitizeUser(rows[0].user);
      if (!appUser.isActive) {
        res.status(403).json({ error: 'Akun Anda sedang dinonaktifkan. Hubungi Super Admin.' });
        return;
      }
      req.appUser = appUser;
      req.sessionTokenHash = tokenHash;
      next();
      return;
    }

    // Path 2: Firebase Auth Google ID token
    const decoded = await adminAuth.verifyIdToken(token);
    req.firebaseUser = decoded;
    const appUser = await syncAndResolveGoogleUser(decoded);
    if (!appUser) {
      res.status(403).json({
        error:
          'Akun Google Anda belum terdaftar sebagai petugas/admin LQBS. Hubungi Super Admin untuk menambahkan email Anda.',
      });
      return;
    }
    if (!appUser.isActive) {
      res.status(403).json({
        error: 'Akun Anda sedang dinonaktifkan. Hubungi Super Admin.',
      });
      return;
    }
    req.appUser = appUser;
    next();
  } catch (error) {
    console.error('Auth verification error:', error);
    res.status(401).json({ error: 'Sesi login tidak valid atau telah berakhir.' });
  }
};

export const requireRole = (allowed: AppRole[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.appUser || !allowed.includes(req.appUser.role)) {
      res.status(403).json({
        error: 'Anda tidak memiliki hak akses untuk tindakan ini.',
      });
      return;
    }
    next();
  };
};
