import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { and, asc, desc, eq, gte, ilike, lte, or, sql } from 'drizzle-orm';
import { db, isDbConfigured } from './src/db/index.ts';
import {
  applicationSettings,
  auditLogs,
  guestCategories,
  guestVisits,
  guests,
  notifications,
  schoolDepartments,
  userSessions,
  users,
  visitPurposes,
} from './src/db/schema.ts';
import {
  extractAuthToken,
  requireAuth,
  requireRole,
  sanitizeUser,
  syncAndResolveGoogleUser,
  type AuthRequest,
  type AppRole,
} from './src/middleware/auth.ts';
import { adminAuth } from './src/lib/firebase-admin.ts';
import {
  createSessionToken,
  hashPassword,
  hashSessionToken,
  verifyPassword,
} from './src/lib/password.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const JAKARTA_TZ = 'Asia/Jakarta';
const VALID_ROLES: AppRole[] = ['SUPER_ADMIN', 'ADMIN_TU', 'KEPALA_SEKOLAH'];

function getJakartaParts(date: Date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: JAKARTA_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const year = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return {
    yearNum: Number(year),
    year,
    month,
    day,
    dateKey: `${year}-${month}-${day}`,
    monthKey: `${year}-${month}`,
  };
}

function cleanStr(val: unknown, maxLen = 500): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function isValidImageDataUrl(val: string): boolean {
  if (!val) return true;
  if (val.length > 2_500_000) return false;
  return (
    val.startsWith('data:image/jpeg;base64,') ||
    val.startsWith('data:image/png;base64,') ||
    val.startsWith('data:image/webp;base64,') ||
    val.startsWith('/') ||
    val.startsWith('https://')
  );
}

function isSafeWebhookUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

async function getSettingsRow() {
  const rows = await db.select().from(applicationSettings).limit(1);
  if (rows.length > 0) return rows[0];
  const [created] = await db.insert(applicationSettings).values({}).returning();
  return created;
}

async function logAudit(params: {
  userId?: number | null;
  userEmail?: string;
  action: string;
  entityType: string;
  entityId?: string | number;
  details?: string;
}) {
  try {
    await db.insert(auditLogs).values({
      userId: params.userId ?? null,
      userEmail: params.userEmail ?? 'system',
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId !== undefined ? String(params.entityId) : '',
      details: (params.details ?? '').slice(0, 1000),
    });
  } catch (err) {
    console.error('Audit log insert failed:', err);
  }
}

async function sendWhatsAppNotificationIfEnabled(params: {
  enabled: boolean;
  targetPhone: string;
  guestName: string;
  visitNumber: string;
  purposeName: string;
  personToMeet: string;
}): Promise<'TIDAK_AKTIF' | 'TERKIRIM' | 'GAGAL' | 'MENUNGGU_KONFIGURASI'> {
  if (!params.enabled) return 'TIDAK_AKTIF';
  const apiUrl = process.env['WHATSAPP_API_URL']?.trim() ?? '';
  const apiToken = process.env['WHATSAPP_API_TOKEN']?.trim() ?? '';
  if (!apiUrl || !apiToken || !isSafeWebhookUrl(apiUrl) || !params.targetPhone) {
    return 'MENUNGGU_KONFIGURASI';
  }
  try {
    const bodyText =
      `Assalamu'alaikum Wr. Wb.\n` +
      `Notifikasi Buku Tamu Digital LQBS\n` +
      `No. Kunjungan: ${params.visitNumber}\n` +
      `Tamu: ${params.guestName}\n` +
      `Tujuan: ${params.purposeName}\n` +
      `Menemui: ${params.personToMeet}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const resp = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiToken}`,
      },
      body: JSON.stringify({
        to: params.targetPhone,
        message: bodyText,
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    return resp.ok ? 'TERKIRIM' : 'GAGAL';
  } catch (err) {
    console.error('WhatsApp notification dispatch failed:', err);
    return 'GAGAL';
  }
}

async function fetchVisitRows(filters: {
  search?: string;
  categoryId?: number;
  purposeId?: number;
  status?: string;
  personToMeet?: string;
  dateFrom?: string;
  dateTo?: string;
  limit?: number;
}) {
  const conditions = [];

  if (filters.categoryId && Number.isFinite(filters.categoryId)) {
    conditions.push(eq(guestVisits.categoryId, filters.categoryId));
  }
  if (filters.purposeId && Number.isFinite(filters.purposeId)) {
    conditions.push(eq(guestVisits.purposeId, filters.purposeId));
  }
  if (
    filters.status &&
    (filters.status === 'SEDANG BERKUNJUNG' || filters.status === 'SELESAI BERKUNJUNG')
  ) {
    conditions.push(eq(guestVisits.status, filters.status));
  }
  if (filters.personToMeet) {
    conditions.push(ilike(guestVisits.personToMeet, `%${filters.personToMeet}%`));
  }
  if (filters.dateFrom && /^\d{4}-\d{2}-\d{2}$/.test(filters.dateFrom)) {
    conditions.push(gte(guestVisits.visitDate, filters.dateFrom));
  }
  if (filters.dateTo && /^\d{4}-\d{2}-\d{2}$/.test(filters.dateTo)) {
    conditions.push(lte(guestVisits.visitDate, filters.dateTo));
  }
  if (filters.search) {
    const pattern = `%${filters.search}%`;
    conditions.push(
      or(
        ilike(guests.fullName, pattern),
        ilike(guests.whatsapp, pattern),
        ilike(guests.institution, pattern),
        ilike(guestVisits.visitNumber, pattern),
        ilike(guestVisits.personToMeet, pattern),
      ),
    );
  }

  const baseQuery = db
    .select({
      id: guestVisits.id,
      visitNumber: guestVisits.visitNumber,
      visitDate: guestVisits.visitDate,
      checkInTime: guestVisits.checkInTime,
      checkOutTime: guestVisits.checkOutTime,
      durationMinutes: guestVisits.durationMinutes,
      status: guestVisits.status,
      guestId: guests.id,
      guestName: guests.fullName,
      gender: guests.gender,
      whatsapp: guests.whatsapp,
      institution: guests.institution,
      address: guests.address,
      email: guests.email,
      categoryId: guestCategories.id,
      categoryName: guestCategories.name,
      purposeId: visitPurposes.id,
      purposeName: visitPurposes.name,
      departmentId: guestVisits.departmentId,
      departmentName: guestVisits.departmentName,
      personToMeet: guestVisits.personToMeet,
      notes: guestVisits.notes,
      partySize: guestVisits.partySize,
      photoDataUrl: guestVisits.photoDataUrl,
      receiptToken: guestVisits.receiptToken,
    })
    .from(guestVisits)
    .innerJoin(guests, eq(guestVisits.guestId, guests.id))
    .innerJoin(guestCategories, eq(guestVisits.categoryId, guestCategories.id))
    .innerJoin(visitPurposes, eq(guestVisits.purposeId, visitPurposes.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(guestVisits.checkInTime));

  if (filters.limit && filters.limit > 0) {
    return baseQuery.limit(filters.limit);
  }
  return baseQuery;
}

const app = express();
app.set('trust proxy', 1);
const allowedOrigins = (process.env['ALLOWED_ORIGINS'] ?? '')
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

app.use((req: Request, res: Response, next: NextFunction) => {
  const origin = req.headers.origin;
  if (origin && allowedOrigins.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, Authorization, X-LQBS-Session, Accept',
    );
  }
  if (req.method === 'OPTIONS' && req.path.startsWith('/api')) {
    res.status(204).end();
    return;
  }
  next();
});

app.use(express.json({ limit: '5mb' }));
app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
  if (err && typeof err === 'object' && 'status' in err && (err as { status?: number }).status === 400 && req.path.startsWith('/api')) {
    res.status(400).json({ error: 'Format data permintaan tidak valid.' });
    return;
  }
  next(err);
});

// =========================================================================
// PUBLIC API ROUTES (No authentication required; no other guests' PII leaked)
// =========================================================================

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true, dbConfigured: isDbConfigured() });
});

app.use('/api', (req: Request, res: Response, next: NextFunction) => {
  if (req.path === '/health') {
    next();
    return;
  }
  if (!isDbConfigured()) {
    res.status(503).json({
      error:
        'Database PostgreSQL belum terhubung pada server ini. Tambahkan DATABASE_URL (atau SQL_HOST, SQL_USER, SQL_PASSWORD, SQL_DB_NAME) di Environment Variables lalu deploy ulang.',
    });
    return;
  }
  next();
});

app.get('/api/public/config', async (_req: Request, res: Response) => {
  try {
    const [settings, categories, purposes, departments] = await Promise.all([
      getSettingsRow(),
      db
        .select()
        .from(guestCategories)
        .where(eq(guestCategories.isActive, true))
        .orderBy(asc(guestCategories.sortOrder), asc(guestCategories.name)),
      db
        .select()
        .from(visitPurposes)
        .where(eq(visitPurposes.isActive, true))
        .orderBy(asc(visitPurposes.sortOrder), asc(visitPurposes.name)),
      db
        .select({
          id: schoolDepartments.id,
          name: schoolDepartments.name,
          headName: schoolDepartments.headName,
          isActive: schoolDepartments.isActive,
        })
        .from(schoolDepartments)
        .where(eq(schoolDepartments.isActive, true))
        .orderBy(asc(schoolDepartments.name)),
    ]);

    res.json({
      settings: {
        schoolName: settings.schoolName,
        schoolShortName: settings.schoolShortName,
        tagline: settings.tagline,
        logoUrl: settings.logoUrl,
        address: settings.address,
        phone: settings.phone,
        whatsapp: settings.whatsapp,
        email: settings.email,
        operatingHours: settings.operatingHours,
        principalName: settings.principalName,
        receptionistName: settings.receptionistName,
        visitNumberPrefix: settings.visitNumberPrefix,
        visitNumberSeparator: settings.visitNumberSeparator,
        visitNumberPadding: settings.visitNumberPadding,
        welcomeMessage: settings.welcomeMessage,
        blessingMessage: settings.blessingMessage,
        thankYouMessage: settings.thankYouMessage,
        enableGuestPhoto: settings.enableGuestPhoto,
        enableWhatsappNotif: settings.enableWhatsappNotif,
        qrTargetUrl: settings.qrTargetUrl,
      },
      categories,
      purposes,
      departments: departments.map((d) => ({ ...d, whatsappNumber: '' })),
    });
  } catch (error) {
    console.error('Failed to load public config:', error);
    res.status(500).json({ error: 'Gagal memuat konfigurasi buku tamu.' });
  }
});

app.post('/api/public/visits', async (req: Request, res: Response) => {
  try {
    const body = req.body ?? {};
    const fullName = cleanStr(body.fullName, 160);
    const gender = body.gender === 'Perempuan' ? 'Perempuan' : body.gender === 'Laki-laki' ? 'Laki-laki' : '';
    const whatsapp = cleanStr(body.whatsapp, 30).replace(/[^\d+-\s]/g, '');
    const institution = cleanStr(body.institution, 180) || 'Pribadi / Umum';
    const address = cleanStr(body.address, 400);
    const email = cleanStr(body.email, 160);
    const categoryId = Number(body.categoryId);
    const purposeId = Number(body.purposeId);
    const departmentId = body.departmentId ? Number(body.departmentId) : null;
    const personToMeet = cleanStr(body.personToMeet, 160);
    const notes = cleanStr(body.notes, 800);
    const partySize = Math.min(Math.max(Math.floor(Number(body.partySize) || 1), 1), 100);
    const rawPhoto = typeof body.photoDataUrl === 'string' ? body.photoDataUrl.trim() : '';

    if (!fullName || fullName.length < 2) {
      res.status(400).json({ error: 'Nama lengkap wajib diisi (minimal 2 karakter).' });
      return;
    }
    if (!gender) {
      res.status(400).json({ error: 'Jenis kelamin wajib dipilih.' });
      return;
    }
    const digitsOnly = whatsapp.replace(/\D/g, '');
    if (digitsOnly.length < 8) {
      res.status(400).json({ error: 'Nomor WhatsApp tidak valid (minimal 8 digit).' });
      return;
    }
    if (!address || address.length < 4) {
      res.status(400).json({ error: 'Alamat lengkap wajib diisi.' });
      return;
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Format email tidak valid.' });
      return;
    }
    if (!Number.isInteger(categoryId) || categoryId <= 0) {
      res.status(400).json({ error: 'Kategori tamu wajib dipilih.' });
      return;
    }
    if (!Number.isInteger(purposeId) || purposeId <= 0) {
      res.status(400).json({ error: 'Tujuan kunjungan wajib dipilih.' });
      return;
    }
    if (!personToMeet) {
      res.status(400).json({ error: 'Nama orang yang ingin ditemui wajib diisi.' });
      return;
    }
    if (!isValidImageDataUrl(rawPhoto)) {
      res.status(400).json({ error: 'Format atau ukuran foto tidak valid (maks. 2 MB).' });
      return;
    }

    const [settings, categoryRow, purposeRow] = await Promise.all([
      getSettingsRow(),
      db.select().from(guestCategories).where(eq(guestCategories.id, categoryId)).limit(1),
      db.select().from(visitPurposes).where(eq(visitPurposes.id, purposeId)).limit(1),
    ]);

    if (categoryRow.length === 0) {
      res.status(400).json({ error: 'Kategori tamu tidak ditemukan.' });
      return;
    }
    if (purposeRow.length === 0) {
      res.status(400).json({ error: 'Tujuan kunjungan tidak ditemukan.' });
      return;
    }

    let resolvedDeptId: number | null = null;
    let resolvedDeptName = cleanStr(body.departmentName, 160);
    let deptWhatsapp = settings.whatsapp;

    if (departmentId && Number.isInteger(departmentId) && departmentId > 0) {
      const deptRows = await db
        .select()
        .from(schoolDepartments)
        .where(eq(schoolDepartments.id, departmentId))
        .limit(1);
      if (deptRows.length > 0) {
        resolvedDeptId = deptRows[0].id;
        resolvedDeptName = deptRows[0].name;
        if (deptRows[0].whatsappNumber) {
          deptWhatsapp = deptRows[0].whatsappNumber;
        }
      }
    }

    // Anti-double-submit protection (60 seconds window)
    const oneMinuteAgo = new Date(Date.now() - 60_000);
    const duplicate = await db
      .select({ id: guestVisits.id, visitNumber: guestVisits.visitNumber })
      .from(guestVisits)
      .innerJoin(guests, eq(guestVisits.guestId, guests.id))
      .where(
        and(
          eq(guests.whatsapp, whatsapp),
          eq(guestVisits.purposeId, purposeId),
          ilike(guestVisits.personToMeet, personToMeet),
          gte(guestVisits.createdAt, oneMinuteAgo),
        ),
      )
      .limit(1);

    if (duplicate.length > 0) {
      res.status(409).json({
        error: `Data kunjungan yang sama baru saja tercatat (${duplicate[0].visitNumber}). Mohon tunggu sebentar sebelum mengirim ulang.`,
      });
      return;
    }

    const { yearNum, year, dateKey } = getJakartaParts(new Date());
    const prefix = (settings.visitNumberPrefix || 'LQBS/BT').trim();
    const sep = (settings.visitNumberSeparator || '/').trim() || '/';
    const pad = Math.min(Math.max(settings.visitNumberPadding || 4, 3), 6);
    const receiptToken = crypto.randomBytes(24).toString('base64url');
    const photoToSave = settings.enableGuestPhoto ? rawPhoto : '';

    // Atomic guest reuse + unique sequence visit number
    let createdVisit: typeof guestVisits.$inferSelect | null = null;
    let guestRecord: typeof guests.$inferSelect | null = null;

    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        await db.transaction(async (tx) => {
          // Find existing guest by exact whatsapp & lower name, or create new
          const existingGuests = await tx
            .select()
            .from(guests)
            .where(and(eq(guests.whatsapp, whatsapp), ilike(guests.fullName, fullName)))
            .limit(1);

          if (existingGuests.length > 0) {
            const [updatedGuest] = await tx
              .update(guests)
              .set({
                gender,
                institution,
                address,
                email: email || existingGuests[0].email,
                updatedAt: new Date(),
              })
              .where(eq(guests.id, existingGuests[0].id))
              .returning();
            guestRecord = updatedGuest;
          } else {
            const [insertedGuest] = await tx
              .insert(guests)
              .values({ fullName, gender, whatsapp, institution, address, email })
              .returning();
            guestRecord = insertedGuest;
          }

          const seqResult = await tx
            .select({
              maxSeq: sql<number>`coalesce(max(${guestVisits.sequenceNumber}), 0)::int`,
            })
            .from(guestVisits)
            .where(eq(guestVisits.visitYear, yearNum));

          const nextSeq = (seqResult[0]?.maxSeq ?? 0) + 1;
          const formattedSeq = String(nextSeq).padStart(pad, '0');
          const visitNumber = `${prefix}${sep}${year}${sep}${formattedSeq}`;

          const [insertedVisit] = await tx
            .insert(guestVisits)
            .values({
              visitNumber,
              visitYear: yearNum,
              sequenceNumber: nextSeq,
              guestId: guestRecord.id,
              categoryId,
              purposeId,
              departmentId: resolvedDeptId,
              departmentName: resolvedDeptName,
              personToMeet,
              notes,
              partySize,
              photoDataUrl: photoToSave,
              visitDate: dateKey,
              checkInTime: new Date(),
              status: 'SEDANG BERKUNJUNG',
              receiptToken,
            })
            .returning();

          createdVisit = insertedVisit;
        });
        break;
      } catch (err: unknown) {
        const pgErr = err as { code?: string; cause?: { code?: string } };
        const code = pgErr?.code ?? pgErr?.cause?.code;
        if (code === '23505' && attempt < 4) {
          continue;
        }
        throw err;
      }
    }

    if (!createdVisit || !guestRecord) {
      res.status(500).json({ error: 'Gagal menyimpan nomor kunjungan. Silakan coba lagi.' });
      return;
    }

    const visit = createdVisit as typeof guestVisits.$inferSelect;
    const guest = guestRecord as typeof guests.$inferSelect;

    // Optional WhatsApp notification + internal dashboard notification
    const waStatus = await sendWhatsAppNotificationIfEnabled({
      enabled: settings.enableWhatsappNotif,
      targetPhone: deptWhatsapp,
      guestName: guest.fullName,
      visitNumber: visit.visitNumber,
      purposeName: purposeRow[0].name,
      personToMeet: visit.personToMeet,
    });

    await db.insert(notifications).values({
      visitId: visit.id,
      title: `Tamu Baru: ${guest.fullName}`,
      message: `${guest.fullName} (${categoryRow[0].name}) ingin bertemu ${visit.personToMeet} — ${purposeRow[0].name}.`,
      guestName: guest.fullName,
      purposeName: purposeRow[0].name,
      personToMeet: visit.personToMeet,
      whatsappStatus: waStatus,
      isRead: false,
    });

    res.status(201).json({
      receipt: {
        visitNumber: visit.visitNumber,
        receiptToken: visit.receiptToken,
        visitDate: visit.visitDate,
        checkInTime: visit.checkInTime.toISOString(),
        guestName: guest.fullName,
        gender: guest.gender,
        whatsapp: guest.whatsapp,
        institution: guest.institution,
        categoryName: categoryRow[0].name,
        purposeName: purposeRow[0].name,
        personToMeet: visit.personToMeet,
        departmentName: visit.departmentName,
        partySize: visit.partySize,
        notes: visit.notes,
        status: visit.status,
        thankYouMessage: settings.thankYouMessage,
        schoolName: settings.schoolName,
        schoolAddress: settings.address,
        schoolLogoUrl: settings.logoUrl,
      },
    });
  } catch (error) {
    console.error('Failed to submit visit:', error);
    res.status(500).json({ error: 'Terjadi kesalahan saat menyimpan data kunjungan.' });
  }
});

app.get('/api/public/visits/receipt/:token', async (req: Request, res: Response) => {
  try {
    const token = cleanStr(req.params.token, 100);
    if (!token || token.length < 16) {
      res.status(404).json({ error: 'Bukti kunjungan tidak ditemukan.' });
      return;
    }

    const rows = await db
      .select({
        visitNumber: guestVisits.visitNumber,
        receiptToken: guestVisits.receiptToken,
        visitDate: guestVisits.visitDate,
        checkInTime: guestVisits.checkInTime,
        guestName: guests.fullName,
        gender: guests.gender,
        whatsapp: guests.whatsapp,
        institution: guests.institution,
        categoryName: guestCategories.name,
        purposeName: visitPurposes.name,
        personToMeet: guestVisits.personToMeet,
        departmentName: guestVisits.departmentName,
        partySize: guestVisits.partySize,
        notes: guestVisits.notes,
        status: guestVisits.status,
      })
      .from(guestVisits)
      .innerJoin(guests, eq(guestVisits.guestId, guests.id))
      .innerJoin(guestCategories, eq(guestVisits.categoryId, guestCategories.id))
      .innerJoin(visitPurposes, eq(guestVisits.purposeId, visitPurposes.id))
      .where(eq(guestVisits.receiptToken, token))
      .limit(1);

    if (rows.length === 0) {
      res.status(404).json({ error: 'Bukti kunjungan tidak ditemukan.' });
      return;
    }

    const settings = await getSettingsRow();
    res.json({
      receipt: {
        ...rows[0],
        checkInTime: rows[0].checkInTime.toISOString(),
        thankYouMessage: settings.thankYouMessage,
        schoolName: settings.schoolName,
        schoolAddress: settings.address,
        schoolLogoUrl: settings.logoUrl,
      },
    });
  } catch (error) {
    console.error('Failed to fetch receipt:', error);
    res.status(500).json({ error: 'Gagal memuat bukti kunjungan.' });
  }
});

// =========================================================================
// AUTHENTICATION ROUTES (Password + Scrypt Sessions & Google Sign-In)
// =========================================================================

const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 jam
const loginAttempts = new Map<string, { count: number; resetAt: number }>();

function pruneLoginAttempts(now: number) {
  if (loginAttempts.size < 200) return;
  for (const [key, entry] of loginAttempts.entries()) {
    if (now > entry.resetAt) loginAttempts.delete(key);
  }
}

function isLoginRateLimited(key: string): boolean {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || now > entry.resetAt) {
    if (entry) loginAttempts.delete(key);
    return false;
  }
  return entry.count >= 10;
}

function recordFailedLoginAttempt(key: string) {
  const now = Date.now();
  pruneLoginAttempts(now);
  const entry = loginAttempts.get(key);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(key, { count: 1, resetAt: now + 5 * 60_000 });
    return;
  }
  entry.count += 1;
}

function clearLoginRateLimit(key: string) {
  loginAttempts.delete(key);
}

function isTransientDbError(error: unknown): boolean {
  const code =
    error && typeof error === 'object' && 'code' in error && typeof (error as { code?: unknown }).code === 'string'
      ? (error as { code: string }).code
      : '';
  const msg = error instanceof Error ? error.message.toLowerCase() : '';
  return (
    code === 'ECONNREFUSED' ||
    code === 'ECONNRESET' ||
    code === 'ETIMEDOUT' ||
    code === '57P01' ||
    code === '57P03' ||
    code === '08006' ||
    code === '08001' ||
    msg.includes('timeout') ||
    msg.includes('connection terminated')
  );
}

async function createDbSession(userId: number): Promise<string> {
  const { raw, hash } = createSessionToken();
  await db.insert(userSessions).values({
    tokenHash: hash,
    userId,
    expiresAt: new Date(Date.now() + SESSION_TTL_MS),
  });
  return raw;
}

app.get('/api/auth/status', async (_req: Request, res: Response) => {
  try {
    const rows = await db
      .select({ id: users.id, passwordHash: users.passwordHash, role: users.role })
      .from(users)
      .where(eq(users.role, 'SUPER_ADMIN'));
    const hasPasswordAdmin = rows.some((r) => Boolean(r.passwordHash));
    res.json({ hasPasswordAdmin });
  } catch (error) {
    console.error('Auth status check failed:', error);
    res.status(500).json({ error: 'Gagal memeriksa status autentikasi.' });
  }
});

// One-time bootstrap claim: lets the owner set the first Super Admin password safely
// Automatically locks once any SUPER_ADMIN has a passwordHash stored.
app.post('/api/auth/bootstrap', async (req: Request, res: Response) => {
  try {
    const existingAdmins = await db
      .select({ id: users.id, email: users.email, passwordHash: users.passwordHash })
      .from(users)
      .where(eq(users.role, 'SUPER_ADMIN'));

    if (existingAdmins.some((a) => Boolean(a.passwordHash))) {
      res.status(403).json({
        error: 'Kata sandi Super Admin sudah dibuat sebelumnya. Silakan login menggunakan akun Anda.',
      });
      return;
    }

    const username = cleanStr(req.body?.username, 60).toLowerCase().replace(/[^a-z0-9._-]/g, '');
    const email = cleanStr(req.body?.email, 160).toLowerCase() || existingAdmins[0]?.email || 'sultankamile@gmail.com';
    const name = cleanStr(req.body?.name, 160) || 'Super Admin LQBS';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!username || username.length < 3) {
      res.status(400).json({ error: 'Username minimal 3 karakter (huruf, angka, titik, atau strip).' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: 'Kata sandi minimal 8 karakter demi keamanan.' });
      return;
    }

    const dupUser = await db
      .select({ id: users.id, email: users.email })
      .from(users)
      .where(ilike(users.username, username))
      .limit(1);
    if (dupUser.length > 0 && dupUser[0].email !== email) {
      res.status(409).json({ error: 'Username sudah digunakan akun lain.' });
      return;
    }

    const passwordHash = hashPassword(password);
    const existingByEmail = await db
      .select()
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    let adminRow: typeof users.$inferSelect;
    if (existingByEmail.length > 0) {
      const [updated] = await db
        .update(users)
        .set({
          username,
          name,
          role: 'SUPER_ADMIN',
          passwordHash,
          isActive: true,
          lastLoginAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(users.id, existingByEmail[0].id))
        .returning();
      adminRow = updated;
    } else if (existingAdmins.length > 0) {
      const [updated] = await db
        .update(users)
        .set({
          username,
          name,
          email,
          role: 'SUPER_ADMIN',
          passwordHash,
          isActive: true,
          lastLoginAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(users.id, existingAdmins[0].id))
        .returning();
      adminRow = updated;
    } else {
      const [created] = await db
        .insert(users)
        .values({
          username,
          email,
          name,
          role: 'SUPER_ADMIN',
          passwordHash,
          department: 'Pimpinan & Sistem',
          isActive: true,
          lastLoginAt: new Date(),
        })
        .returning();
      adminRow = created;
    }

    const token = await createDbSession(adminRow.id);
    await logAudit({
      userId: adminRow.id,
      userEmail: adminRow.email,
      action: 'SETUP_ADMIN_PASSWORD',
      entityType: 'users',
      entityId: adminRow.id,
      details: `Mengaktifkan kata sandi Super Admin (@${username})`,
    });

    res.status(201).json({ token, user: sanitizeUser(adminRow) });
  } catch (error) {
    console.error('Bootstrap admin password failed:', error);
    res.status(500).json({ error: 'Gagal menyimpan akun Super Admin.' });
  }
});

app.post('/api/auth/login', async (req: Request, res: Response) => {
  try {
    const ip = req.ip || 'unknown';
    const identifier = cleanStr(req.body?.identifier, 160).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!identifier || !password) {
      res.status(400).json({ error: 'Username/email dan kata sandi wajib diisi.' });
      return;
    }

    const rateKey = `${ip}:${identifier}`;
    if (isLoginRateLimited(rateKey)) {
      res.status(429).json({
        error: 'Terlalu banyak percobaan login gagal. Silakan tunggu 5 menit.',
      });
      return;
    }

    const rows = await db
      .select()
      .from(users)
      .where(
        or(
          sql`lower(${users.username}) = ${identifier}`,
          sql`lower(${users.email}) = ${identifier}`,
        ),
      )
      .limit(1);

    if (rows.length === 0 || !verifyPassword(password, rows[0].passwordHash)) {
      recordFailedLoginAttempt(rateKey);
      res.status(401).json({ error: 'Username/email atau kata sandi salah.' });
      return;
    }

    const userRow = rows[0];
    if (!userRow.isActive) {
      res.status(403).json({ error: 'Akun Anda sedang dinonaktifkan. Hubungi Super Admin.' });
      return;
    }

    clearLoginRateLimit(rateKey);
    const [updated] = await db
      .update(users)
      .set({ lastLoginAt: new Date(), updatedAt: new Date() })
      .where(eq(users.id, userRow.id))
      .returning();

    const token = await createDbSession(updated.id);
    await logAudit({
      userId: updated.id,
      userEmail: updated.email,
      action: 'LOGIN_PASSWORD',
      entityType: 'users',
      entityId: updated.id,
      details: `Login berhasil (${updated.role})`,
    });

    res.json({ token, user: sanitizeUser(updated) });
  } catch (error) {
    console.error('Password login failed:', error);
    if (isTransientDbError(error)) {
      res.status(503).json({
        error: 'Database sedang bersiap dari mode siaga. Silakan klik Masuk sekali lagi dalam beberapa detik.',
      });
      return;
    }
    res.status(500).json({ error: 'Terjadi kesalahan saat proses login.' });
  }
});

// Exchange a Firebase Google ID token (sent in JSON body, avoiding proxy JWT header interception)
// for an opaque lqbs_ session token stored in PostgreSQL user_sessions.
app.post('/api/auth/google', async (req: Request, res: Response) => {
  try {
    const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '';
    if (!idToken) {
      res.status(400).json({ error: 'Token login Google tidak ditemukan. Silakan coba kembali.' });
      return;
    }

    let decoded;
    try {
      decoded = await adminAuth.verifyIdToken(idToken);
    } catch (verifyErr) {
      console.error('Google ID token verification failed:', verifyErr);
      res.status(401).json({
        error: 'Token login Google tidak valid atau telah kedaluwarsa. Silakan coba login Google kembali.',
      });
      return;
    }

    const appUser = await syncAndResolveGoogleUser(decoded);
    if (!appUser) {
      const attemptedEmail = (decoded.email ?? '').trim().toLowerCase();
      res.status(403).json({
        error: attemptedEmail
          ? `Akun Google (${attemptedEmail}) belum terdaftar sebagai petugas/admin LQBS. Gunakan email yang terdaftar atau hubungi Super Admin.`
          : 'Akun Google tidak memiliki alamat email yang valid. Silakan gunakan akun lain.',
      });
      return;
    }
    if (!appUser.isActive) {
      res.status(403).json({ error: 'Akun Anda sedang dinonaktifkan. Hubungi Super Admin.' });
      return;
    }

    const [updated] = await db
      .update(users)
      .set({ lastLoginAt: new Date(), updatedAt: new Date() })
      .where(eq(users.id, appUser.id))
      .returning();

    const token = await createDbSession(updated.id);
    await logAudit({
      userId: updated.id,
      userEmail: updated.email,
      action: 'LOGIN_GOOGLE',
      entityType: 'users',
      entityId: updated.id,
      details: `Login Google berhasil (${updated.role})`,
    });

    res.json({ token, user: sanitizeUser(updated) });
  } catch (error) {
    console.error('Google login exchange failed:', error);
    if (isTransientDbError(error)) {
      res.status(503).json({
        error: 'Database sedang bersiap dari mode siaga. Silakan klik Masuk Google sekali lagi.',
      });
      return;
    }
    res.status(500).json({ error: 'Terjadi kesalahan server saat memproses login Google.' });
  }
});

app.post('/api/auth/logout', async (req: Request, res: Response) => {
  try {
    const token = extractAuthToken(req);
    if (token.startsWith('lqbs_')) {
      await db
        .delete(userSessions)
        .where(eq(userSessions.tokenHash, hashSessionToken(token)));
    }
    res.json({ ok: true });
  } catch (error) {
    console.error('Logout failed:', error);
    res.json({ ok: true });
  }
});

app.post('/api/auth/change-password', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    if (newPassword.length < 8) {
      res.status(400).json({ error: 'Kata sandi baru minimal 8 karakter.' });
      return;
    }

    const rows = await db.select().from(users).where(eq(users.id, req.appUser!.id)).limit(1);
    if (rows.length === 0) {
      res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
      return;
    }

    if (rows[0].passwordHash && !verifyPassword(currentPassword, rows[0].passwordHash)) {
      res.status(400).json({ error: 'Kata sandi lama tidak sesuai.' });
      return;
    }

    await db
      .update(users)
      .set({ passwordHash: hashPassword(newPassword), updatedAt: new Date() })
      .where(eq(users.id, req.appUser!.id));

    await logAudit({
      userId: req.appUser!.id,
      userEmail: req.appUser!.email,
      action: 'CHANGE_PASSWORD',
      entityType: 'users',
      entityId: req.appUser!.id,
      details: 'Mengubah kata sandi akun sendiri',
    });

    res.json({ ok: true });
  } catch (error) {
    console.error('Change password failed:', error);
    res.status(500).json({ error: 'Gagal mengubah kata sandi.' });
  }
});

// =========================================================================
// PROTECTED ADMIN / STAFF ROUTES (Session / Firebase Auth + RBAC)
// =========================================================================

app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res: Response) => {
  res.json({ user: req.appUser });
});

app.get('/api/admin/dashboard', requireAuth, async (_req: AuthRequest, res: Response) => {
  try {
    const allVisits = await fetchVisitRows({});
    const notifRows = await db
      .select()
      .from(notifications)
      .orderBy(desc(notifications.createdAt))
      .limit(25);

    const { dateKey, monthKey, year } = getJakartaParts(new Date());

    let todayCount = 0;
    let monthCount = 0;
    let yearCount = 0;
    let activeNowCount = 0;
    let parentCount = 0;
    let institutionCount = 0;
    let publicCount = 0;

    const categoryMap = new Map<string, number>();
    const purposeMap = new Map<string, number>();
    const dailyMap = new Map<string, number>();
    const monthlyMap = new Map<string, number>();

    // Initialize last 14 days
    for (let i = 13; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86_400_000);
      const dk = getJakartaParts(d).dateKey;
      dailyMap.set(dk, 0);
    }

    // Initialize 12 months for current year
    const monthLabels = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    for (let m = 1; m <= 12; m++) {
      monthlyMap.set(`${year}-${String(m).padStart(2, '0')}`, 0);
    }

    for (const v of allVisits) {
      if (v.visitDate === dateKey) todayCount++;
      if (v.visitDate.startsWith(monthKey)) monthCount++;
      if (v.visitDate.startsWith(year)) yearCount++;
      if (v.status === 'SEDANG BERKUNJUNG') activeNowCount++;

      const catLower = v.categoryName.toLowerCase();
      if (catLower.includes('orang tua') || catLower.includes('wali santri')) {
        parentCount++;
      } else if (
        catLower.includes('dinas') ||
        catLower.includes('instansi') ||
        catLower.includes('mitra') ||
        catLower.includes('yayasan')
      ) {
        institutionCount++;
      } else if (catLower.includes('masyarakat')) {
        publicCount++;
      }

      categoryMap.set(v.categoryName, (categoryMap.get(v.categoryName) ?? 0) + 1);
      purposeMap.set(v.purposeName, (purposeMap.get(v.purposeName) ?? 0) + 1);

      if (dailyMap.has(v.visitDate)) {
        dailyMap.set(v.visitDate, (dailyMap.get(v.visitDate) ?? 0) + 1);
      }
      const vm = v.visitDate.slice(0, 7);
      if (monthlyMap.has(vm)) {
        monthlyMap.set(vm, (monthlyMap.get(vm) ?? 0) + 1);
      }
    }

    const dailySeries = Array.from(dailyMap.entries()).map(([date, count]) => ({
      date,
      label: date.slice(8, 10) + '/' + date.slice(5, 7),
      count,
    }));

    const monthlySeries = Array.from(monthlyMap.entries()).map(([key, count]) => ({
      month: monthLabels[Number(key.slice(5, 7)) - 1] ?? key,
      count,
    }));

    const categorySeries = Array.from(categoryMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);

    const purposeSeries = Array.from(purposeMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);

    const unreadNotifCount = notifRows.filter((n) => !n.isRead).length;

    res.json({
      stats: {
        todayCount,
        monthCount,
        yearCount,
        activeNowCount,
        parentCount,
        institutionCount,
        publicCount,
        unreadNotifCount,
      },
      dailySeries,
      monthlySeries,
      categorySeries,
      purposeSeries,
      recentVisits: allVisits.slice(0, 8),
      notifications: notifRows,
    });
  } catch (error) {
    console.error('Failed to build dashboard:', error);
    res.status(500).json({ error: 'Gagal memuat statistik dashboard.' });
  }
});

app.get('/api/admin/visits', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const rows = await fetchVisitRows({
      search: cleanStr(req.query.search, 160),
      categoryId: req.query.categoryId ? Number(req.query.categoryId) : undefined,
      purposeId: req.query.purposeId ? Number(req.query.purposeId) : undefined,
      status: cleanStr(req.query.status, 40),
      personToMeet: cleanStr(req.query.personToMeet, 160),
      dateFrom: cleanStr(req.query.dateFrom, 20),
      dateTo: cleanStr(req.query.dateTo, 20),
    });
    res.json({ visits: rows });
  } catch (error) {
    console.error('Failed to fetch visits:', error);
    res.status(500).json({ error: 'Gagal memuat data kunjungan.' });
  }
});

app.post(
  '/api/admin/visits/:id/checkout',
  requireAuth,
  requireRole(['SUPER_ADMIN', 'ADMIN_TU']),
  async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'ID kunjungan tidak valid.' });
        return;
      }

      const existing = await db.select().from(guestVisits).where(eq(guestVisits.id, id)).limit(1);
      if (existing.length === 0) {
        res.status(404).json({ error: 'Data kunjungan tidak ditemukan.' });
        return;
      }
      if (existing[0].status === 'SELESAI BERKUNJUNG') {
        res.status(400).json({ error: 'Tamu ini sudah tercatat selesai berkunjung.' });
        return;
      }

      const now = new Date();
      const durationMinutes = Math.max(
        1,
        Math.round((now.getTime() - new Date(existing[0].checkInTime).getTime()) / 60_000),
      );

      const [updated] = await db
        .update(guestVisits)
        .set({
          checkOutTime: now,
          durationMinutes,
          status: 'SELESAI BERKUNJUNG',
          checkedOutByUserId: req.appUser!.id,
          updatedAt: now,
        })
        .where(eq(guestVisits.id, id))
        .returning();

      await logAudit({
        userId: req.appUser!.id,
        userEmail: req.appUser!.email,
        action: 'CHECK_OUT',
        entityType: 'guest_visits',
        entityId: id,
        details: `Check-out kunjungan ${updated.visitNumber} (durasi ${durationMinutes} menit)`,
      });

      res.json({ visit: updated });
    } catch (error) {
      console.error('Check-out failed:', error);
      res.status(500).json({ error: 'Gagal memproses check-out tamu.' });
    }
  },
);

app.put(
  '/api/admin/visits/:id',
  requireAuth,
  requireRole(['SUPER_ADMIN', 'ADMIN_TU']),
  async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'ID kunjungan tidak valid.' });
        return;
      }
      const existing = await db.select().from(guestVisits).where(eq(guestVisits.id, id)).limit(1);
      if (existing.length === 0) {
        res.status(404).json({ error: 'Data kunjungan tidak ditemukan.' });
        return;
      }

      const body = req.body ?? {};
      const guestName = cleanStr(body.guestName, 160);
      const whatsapp = cleanStr(body.whatsapp, 30);
      const institution = cleanStr(body.institution, 180) || '-';
      const address = cleanStr(body.address, 400);
      const email = cleanStr(body.email, 160);
      const personToMeet = cleanStr(body.personToMeet, 160);
      const departmentName = cleanStr(body.departmentName, 160);
      const notes = cleanStr(body.notes, 800);
      const partySize = Math.min(Math.max(Math.floor(Number(body.partySize) || 1), 1), 100);
      const categoryId = Number(body.categoryId) || existing[0].categoryId;
      const purposeId = Number(body.purposeId) || existing[0].purposeId;

      if (guestName || whatsapp || address) {
        await db
          .update(guests)
          .set({
            ...(guestName ? { fullName: guestName } : {}),
            ...(whatsapp ? { whatsapp } : {}),
            ...(institution ? { institution } : {}),
            ...(address ? { address } : {}),
            email,
            updatedAt: new Date(),
          })
          .where(eq(guests.id, existing[0].guestId));
      }

      const [updated] = await db
        .update(guestVisits)
        .set({
          categoryId,
          purposeId,
          personToMeet: personToMeet || existing[0].personToMeet,
          departmentName,
          notes,
          partySize,
          updatedAt: new Date(),
        })
        .where(eq(guestVisits.id, id))
        .returning();

      await logAudit({
        userId: req.appUser!.id,
        userEmail: req.appUser!.email,
        action: 'UPDATE_VISIT',
        entityType: 'guest_visits',
        entityId: id,
        details: `Memperbarui data kunjungan ${updated.visitNumber}`,
      });

      res.json({ visit: updated });
    } catch (error) {
      console.error('Update visit failed:', error);
      res.status(500).json({ error: 'Gagal memperbarui data kunjungan.' });
    }
  },
);

app.delete(
  '/api/admin/visits/:id',
  requireAuth,
  requireRole(['SUPER_ADMIN', 'ADMIN_TU']),
  async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'ID kunjungan tidak valid.' });
        return;
      }
      const existing = await db.select().from(guestVisits).where(eq(guestVisits.id, id)).limit(1);
      if (existing.length === 0) {
        res.status(404).json({ error: 'Data kunjungan tidak ditemukan.' });
        return;
      }
      await db.delete(guestVisits).where(eq(guestVisits.id, id));

      await logAudit({
        userId: req.appUser!.id,
        userEmail: req.appUser!.email,
        action: 'DELETE_VISIT',
        entityType: 'guest_visits',
        entityId: id,
        details: `Menghapus kunjungan ${existing[0].visitNumber}`,
      });

      res.json({ ok: true });
    } catch (error) {
      console.error('Delete visit failed:', error);
      res.status(500).json({ error: 'Gagal menghapus data kunjungan.' });
    }
  },
);

// Notifications
app.get('/api/admin/notifications', requireAuth, async (_req: AuthRequest, res: Response) => {
  try {
    const rows = await db
      .select()
      .from(notifications)
      .orderBy(desc(notifications.createdAt))
      .limit(50);
    res.json({ notifications: rows });
  } catch (error) {
    console.error('Fetch notifications failed:', error);
    res.status(500).json({ error: 'Gagal memuat notifikasi.' });
  }
});

app.post('/api/admin/notifications/:id/read', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'ID notifikasi tidak valid.' });
      return;
    }
    await db.update(notifications).set({ isRead: true }).where(eq(notifications.id, id));
    res.json({ ok: true });
  } catch (error) {
    console.error('Mark notification read failed:', error);
    res.status(500).json({ error: 'Gagal menandai notifikasi.' });
  }
});

app.post('/api/admin/notifications/read-all', requireAuth, async (_req: AuthRequest, res: Response) => {
  try {
    await db.update(notifications).set({ isRead: true }).where(eq(notifications.isRead, false));
    res.json({ ok: true });
  } catch (error) {
    console.error('Mark all notifications read failed:', error);
    res.status(500).json({ error: 'Gagal menandai seluruh notifikasi.' });
  }
});

// Reports & Recapitulation
app.get('/api/admin/reports', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const mode = cleanStr(req.query.mode, 30) || 'monthly';
    let dateFrom = cleanStr(req.query.dateFrom, 20);
    let dateTo = cleanStr(req.query.dateTo, 20);
    const categoryId = req.query.categoryId ? Number(req.query.categoryId) : undefined;
    const purposeId = req.query.purposeId ? Number(req.query.purposeId) : undefined;
    const personToMeet = cleanStr(req.query.personToMeet, 160);

    const { dateKey, monthKey, year } = getJakartaParts(new Date());
    let periodLabel = '';

    if (mode === 'daily') {
      dateFrom = dateFrom || dateKey;
      dateTo = dateTo || dateKey;
      periodLabel = `Laporan Harian (${dateFrom})`;
    } else if (mode === 'weekly') {
      const weekStart = new Date(Date.now() - 6 * 86_400_000);
      dateFrom = dateFrom || getJakartaParts(weekStart).dateKey;
      dateTo = dateTo || dateKey;
      periodLabel = `Laporan Mingguan (${dateFrom} s.d. ${dateTo})`;
    } else if (mode === 'monthly') {
      dateFrom = dateFrom || `${monthKey}-01`;
      dateTo = dateTo || dateKey;
      periodLabel = `Laporan Bulanan (${dateFrom} s.d. ${dateTo})`;
    } else if (mode === 'yearly') {
      dateFrom = dateFrom || `${year}-01-01`;
      dateTo = dateTo || `${year}-12-31`;
      periodLabel = `Laporan Tahunan ${year}`;
    } else {
      periodLabel =
        dateFrom && dateTo
          ? `Periode ${dateFrom} s.d. ${dateTo}`
          : 'Seluruh Periode Kunjungan';
    }

    const visits = await fetchVisitRows({
      dateFrom,
      dateTo,
      categoryId,
      purposeId,
      personToMeet,
    });

    const byCategoryMap = new Map<string, number>();
    const byPurposeMap = new Map<string, number>();
    const byInstitutionMap = new Map<string, number>();
    const byPersonMap = new Map<string, number>();

    let totalGuestsCount = 0;
    let activeCount = 0;
    let completedCount = 0;
    let durationSum = 0;
    let durationCount = 0;

    for (const v of visits) {
      totalGuestsCount += v.partySize;
      if (v.status === 'SEDANG BERKUNJUNG') activeCount++;
      else completedCount++;
      if (typeof v.durationMinutes === 'number' && v.durationMinutes >= 0) {
        durationSum += v.durationMinutes;
        durationCount++;
      }
      byCategoryMap.set(v.categoryName, (byCategoryMap.get(v.categoryName) ?? 0) + 1);
      byPurposeMap.set(v.purposeName, (byPurposeMap.get(v.purposeName) ?? 0) + 1);
      byInstitutionMap.set(v.institution || 'Pribadi', (byInstitutionMap.get(v.institution || 'Pribadi') ?? 0) + 1);
      byPersonMap.set(v.personToMeet, (byPersonMap.get(v.personToMeet) ?? 0) + 1);
    }

    const sortEntries = (m: Map<string, number>) =>
      Array.from(m.entries())
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count);

    res.json({
      periodLabel,
      totalVisits: visits.length,
      totalGuestsCount,
      activeCount,
      completedCount,
      avgDurationMinutes: durationCount > 0 ? Math.round(durationSum / durationCount) : 0,
      byCategory: sortEntries(byCategoryMap),
      byPurpose: sortEntries(byPurposeMap),
      byInstitution: sortEntries(byInstitutionMap),
      byPerson: sortEntries(byPersonMap),
      visits,
    });
  } catch (error) {
    console.error('Report generation failed:', error);
    res.status(500).json({ error: 'Gagal memuat laporan kunjungan.' });
  }
});

// Settings & Master Data
app.get('/api/admin/settings', requireAuth, async (_req: AuthRequest, res: Response) => {
  try {
    const [settings, categories, purposes, departments] = await Promise.all([
      getSettingsRow(),
      db.select().from(guestCategories).orderBy(asc(guestCategories.sortOrder), asc(guestCategories.name)),
      db.select().from(visitPurposes).orderBy(asc(visitPurposes.sortOrder), asc(visitPurposes.name)),
      db.select().from(schoolDepartments).orderBy(asc(schoolDepartments.name)),
    ]);

    res.json({
      settings: {
        ...settings,
        whatsappEnvConfigured: Boolean(
          process.env['WHATSAPP_API_URL'] && process.env['WHATSAPP_API_TOKEN'],
        ),
      },
      categories,
      purposes,
      departments,
    });
  } catch (error) {
    console.error('Load admin settings failed:', error);
    res.status(500).json({ error: 'Gagal memuat pengaturan sistem.' });
  }
});

app.put(
  '/api/admin/settings',
  requireAuth,
  requireRole(['SUPER_ADMIN']),
  async (req: AuthRequest, res: Response) => {
    try {
      const current = await getSettingsRow();
      const b = req.body ?? {};
      const logoUrl = cleanStr(b.logoUrl, 2_500_000);
      if (logoUrl && !isValidImageDataUrl(logoUrl)) {
        res.status(400).json({ error: 'URL/data logo sekolah tidak valid.' });
        return;
      }

      const [updated] = await db
        .update(applicationSettings)
        .set({
          schoolName: cleanStr(b.schoolName, 200) || current.schoolName,
          schoolShortName: cleanStr(b.schoolShortName, 40) || current.schoolShortName,
          tagline: cleanStr(b.tagline, 240) || current.tagline,
          logoUrl: logoUrl || current.logoUrl,
          address: cleanStr(b.address, 400) || current.address,
          phone: cleanStr(b.phone, 40) || current.phone,
          whatsapp: cleanStr(b.whatsapp, 30) || current.whatsapp,
          email: cleanStr(b.email, 160) || current.email,
          operatingHours: cleanStr(b.operatingHours, 160) || current.operatingHours,
          principalName: cleanStr(b.principalName, 160) || current.principalName,
          receptionistName: cleanStr(b.receptionistName, 160) || current.receptionistName,
          visitNumberPrefix: cleanStr(b.visitNumberPrefix, 24) || current.visitNumberPrefix,
          visitNumberSeparator: cleanStr(b.visitNumberSeparator, 4) || current.visitNumberSeparator,
          visitNumberPadding: Math.min(Math.max(Number(b.visitNumberPadding) || 4, 3), 6),
          welcomeMessage: cleanStr(b.welcomeMessage, 600) || current.welcomeMessage,
          blessingMessage: cleanStr(b.blessingMessage, 400) || current.blessingMessage,
          thankYouMessage: cleanStr(b.thankYouMessage, 600) || current.thankYouMessage,
          enableGuestPhoto: typeof b.enableGuestPhoto === 'boolean' ? b.enableGuestPhoto : current.enableGuestPhoto,
          enableWhatsappNotif:
            typeof b.enableWhatsappNotif === 'boolean'
              ? b.enableWhatsappNotif
              : current.enableWhatsappNotif,
          qrTargetUrl: cleanStr(b.qrTargetUrl, 400),
          updatedAt: new Date(),
        })
        .where(eq(applicationSettings.id, current.id))
        .returning();

      await logAudit({
        userId: req.appUser!.id,
        userEmail: req.appUser!.email,
        action: 'UPDATE_SETTINGS',
        entityType: 'application_settings',
        entityId: updated.id,
        details: 'Memperbarui pengaturan sistem & identitas sekolah',
      });

      res.json({ settings: updated });
    } catch (error) {
      console.error('Update settings failed:', error);
      res.status(500).json({ error: 'Gagal menyimpan pengaturan sistem.' });
    }
  },
);

// Master Categories
app.post(
  '/api/admin/categories',
  requireAuth,
  requireRole(['SUPER_ADMIN']),
  async (req: AuthRequest, res: Response) => {
    try {
      const name = cleanStr(req.body?.name, 120);
      if (!name) {
        res.status(400).json({ error: 'Nama kategori wajib diisi.' });
        return;
      }
      const [created] = await db
        .insert(guestCategories)
        .values({
          name,
          description: cleanStr(req.body?.description, 240),
          sortOrder: Number(req.body?.sortOrder) || 99,
          isActive: true,
        })
        .returning();
      await logAudit({
        userId: req.appUser!.id,
        userEmail: req.appUser!.email,
        action: 'CREATE_CATEGORY',
        entityType: 'guest_categories',
        entityId: created.id,
        details: `Menambahkan kategori: ${created.name}`,
      });
      res.status(201).json({ category: created });
    } catch (error) {
      console.error('Create category failed:', error);
      res.status(500).json({ error: 'Gagal menambah kategori (mungkin nama sudah ada).' });
    }
  },
);

app.delete(
  '/api/admin/categories/:id',
  requireAuth,
  requireRole(['SUPER_ADMIN']),
  async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      await db.update(guestCategories).set({ isActive: false }).where(eq(guestCategories.id, id));
      await logAudit({
        userId: req.appUser!.id,
        userEmail: req.appUser!.email,
        action: 'DEACTIVATE_CATEGORY',
        entityType: 'guest_categories',
        entityId: id,
        details: `Menonaktifkan kategori #${id}`,
      });
      res.json({ ok: true });
    } catch (error) {
      console.error('Deactivate category failed:', error);
      res.status(500).json({ error: 'Gagal menonaktifkan kategori.' });
    }
  },
);

// Master Purposes
app.post(
  '/api/admin/purposes',
  requireAuth,
  requireRole(['SUPER_ADMIN']),
  async (req: AuthRequest, res: Response) => {
    try {
      const name = cleanStr(req.body?.name, 140);
      if (!name) {
        res.status(400).json({ error: 'Nama tujuan wajib diisi.' });
        return;
      }
      const [created] = await db
        .insert(visitPurposes)
        .values({
          name,
          description: cleanStr(req.body?.description, 240),
          sortOrder: Number(req.body?.sortOrder) || 99,
          isActive: true,
        })
        .returning();
      await logAudit({
        userId: req.appUser!.id,
        userEmail: req.appUser!.email,
        action: 'CREATE_PURPOSE',
        entityType: 'visit_purposes',
        entityId: created.id,
        details: `Menambahkan tujuan: ${created.name}`,
      });
      res.status(201).json({ purpose: created });
    } catch (error) {
      console.error('Create purpose failed:', error);
      res.status(500).json({ error: 'Gagal menambah tujuan kunjungan.' });
    }
  },
);

app.delete(
  '/api/admin/purposes/:id',
  requireAuth,
  requireRole(['SUPER_ADMIN']),
  async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      await db.update(visitPurposes).set({ isActive: false }).where(eq(visitPurposes.id, id));
      await logAudit({
        userId: req.appUser!.id,
        userEmail: req.appUser!.email,
        action: 'DEACTIVATE_PURPOSE',
        entityType: 'visit_purposes',
        entityId: id,
        details: `Menonaktifkan tujuan #${id}`,
      });
      res.json({ ok: true });
    } catch (error) {
      console.error('Deactivate purpose failed:', error);
      res.status(500).json({ error: 'Gagal menonaktifkan tujuan.' });
    }
  },
);

// Master Departments
app.post(
  '/api/admin/departments',
  requireAuth,
  requireRole(['SUPER_ADMIN']),
  async (req: AuthRequest, res: Response) => {
    try {
      const name = cleanStr(req.body?.name, 140);
      if (!name) {
        res.status(400).json({ error: 'Nama bagian/unit wajib diisi.' });
        return;
      }
      const [created] = await db
        .insert(schoolDepartments)
        .values({
          name,
          headName: cleanStr(req.body?.headName, 140),
          whatsappNumber: cleanStr(req.body?.whatsappNumber, 30),
          isActive: true,
        })
        .returning();
      await logAudit({
        userId: req.appUser!.id,
        userEmail: req.appUser!.email,
        action: 'CREATE_DEPARTMENT',
        entityType: 'school_departments',
        entityId: created.id,
        details: `Menambahkan bagian: ${created.name}`,
      });
      res.status(201).json({ department: created });
    } catch (error) {
      console.error('Create department failed:', error);
      res.status(500).json({ error: 'Gagal menambah bagian/unit sekolah.' });
    }
  },
);

app.delete(
  '/api/admin/departments/:id',
  requireAuth,
  requireRole(['SUPER_ADMIN']),
  async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      await db.update(schoolDepartments).set({ isActive: false }).where(eq(schoolDepartments.id, id));
      await logAudit({
        userId: req.appUser!.id,
        userEmail: req.appUser!.email,
        action: 'DEACTIVATE_DEPARTMENT',
        entityType: 'school_departments',
        entityId: id,
        details: `Menonaktifkan bagian #${id}`,
      });
      res.json({ ok: true });
    } catch (error) {
      console.error('Deactivate department failed:', error);
      res.status(500).json({ error: 'Gagal menonaktifkan bagian/unit.' });
    }
  },
);

// Users Management (SUPER_ADMIN only)
app.get(
  '/api/admin/users',
  requireAuth,
  requireRole(['SUPER_ADMIN']),
  async (_req: AuthRequest, res: Response) => {
    try {
      const rows = await db.select().from(users).orderBy(asc(users.id));
      res.json({ users: rows.map(sanitizeUser) });
    } catch (error) {
      console.error('Fetch users failed:', error);
      res.status(500).json({ error: 'Gagal memuat daftar pengguna.' });
    }
  },
);

app.post(
  '/api/admin/users',
  requireAuth,
  requireRole(['SUPER_ADMIN']),
  async (req: AuthRequest, res: Response) => {
    try {
      const email = cleanStr(req.body?.email, 160).toLowerCase();
      const name = cleanStr(req.body?.name, 160);
      const rawUsername = cleanStr(req.body?.username, 60).toLowerCase().replace(/[^a-z0-9._-]/g, '');
      const username = rawUsername || null;
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const role = VALID_ROLES.includes(req.body?.role) ? (req.body.role as AppRole) : 'ADMIN_TU';

      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ error: 'Email yang valid wajib diisi.' });
        return;
      }
      if (!name) {
        res.status(400).json({ error: 'Nama pengguna wajib diisi.' });
        return;
      }
      if (password && password.length < 8) {
        res.status(400).json({ error: 'Kata sandi minimal 8 karakter.' });
        return;
      }
      if (username) {
        const dup = await db
          .select({ id: users.id })
          .from(users)
          .where(ilike(users.username, username))
          .limit(1);
        if (dup.length > 0) {
          res.status(409).json({ error: `Username "${username}" sudah digunakan.` });
          return;
        }
      }

      const [created] = await db
        .insert(users)
        .values({
          email,
          username,
          passwordHash: password ? hashPassword(password) : null,
          name,
          role,
          phone: cleanStr(req.body?.phone, 30),
          department: cleanStr(req.body?.department, 120) || 'Tata Usaha',
          isActive: true,
        })
        .returning();

      await logAudit({
        userId: req.appUser!.id,
        userEmail: req.appUser!.email,
        action: 'CREATE_USER',
        entityType: 'users',
        entityId: created.id,
        details: `Menambahkan akun ${created.email} (${created.role}${username ? `, @${username}` : ''})`,
      });

      res.status(201).json({ user: sanitizeUser(created) });
    } catch (error) {
      console.error('Create user failed:', error);
      res.status(500).json({ error: 'Email sudah terdaftar atau gagal menambahkan akun.' });
    }
  },
);

app.put(
  '/api/admin/users/:id',
  requireAuth,
  requireRole(['SUPER_ADMIN']),
  async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      const existing = await db.select().from(users).where(eq(users.id, id)).limit(1);
      if (existing.length === 0) {
        res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
        return;
      }
      const role = VALID_ROLES.includes(req.body?.role)
        ? (req.body.role as AppRole)
        : (existing[0].role as AppRole);
      const isActive = typeof req.body?.isActive === 'boolean' ? req.body.isActive : existing[0].isActive;

      // Prevent deactivating self
      if (id === req.appUser!.id && (!isActive || role !== 'SUPER_ADMIN')) {
        res.status(400).json({ error: 'Anda tidak dapat menonaktifkan atau menurunkan hak akses akun Anda sendiri.' });
        return;
      }

      const nextEmail = cleanStr(req.body?.email, 160).toLowerCase() || existing[0].email;
      const rawUsername =
        typeof req.body?.username === 'string'
          ? req.body.username.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '')
          : undefined;
      const nextUsername = rawUsername !== undefined ? rawUsername || null : existing[0].username;

      if (nextUsername && nextUsername !== existing[0].username) {
        const dup = await db
          .select({ id: users.id })
          .from(users)
          .where(ilike(users.username, nextUsername))
          .limit(1);
        if (dup.length > 0 && dup[0].id !== id) {
          res.status(409).json({ error: `Username "${nextUsername}" sudah digunakan.` });
          return;
        }
      }

      const newPassword = typeof req.body?.password === 'string' ? req.body.password : '';
      if (newPassword && newPassword.length < 8) {
        res.status(400).json({ error: 'Kata sandi baru minimal 8 karakter.' });
        return;
      }

      const [updated] = await db
        .update(users)
        .set({
          name: cleanStr(req.body?.name, 160) || existing[0].name,
          email: nextEmail,
          username: nextUsername,
          ...(newPassword ? { passwordHash: hashPassword(newPassword) } : {}),
          role,
          phone: typeof req.body?.phone === 'string' ? cleanStr(req.body.phone, 30) : existing[0].phone,
          department: cleanStr(req.body?.department, 120) || existing[0].department,
          isActive,
          updatedAt: new Date(),
        })
        .where(eq(users.id, id))
        .returning();

      // Revoke active sessions if user was deactivated or password reset
      if (!isActive || newPassword) {
        await db.delete(userSessions).where(eq(userSessions.userId, id));
      }

      await logAudit({
        userId: req.appUser!.id,
        userEmail: req.appUser!.email,
        action: newPassword ? 'RESET_USER_PASSWORD' : 'UPDATE_USER',
        entityType: 'users',
        entityId: id,
        details: `Memperbarui akun ${updated.email} (${updated.role}, aktif: ${updated.isActive}${newPassword ? ', kata sandi diperbarui' : ''})`,
      });

      res.json({ user: sanitizeUser(updated) });
    } catch (error) {
      console.error('Update user failed:', error);
      res.status(500).json({ error: 'Gagal memperbarui akun pengguna.' });
    }
  },
);

// Audit Logs (SUPER_ADMIN only)
app.get(
  '/api/admin/audit-logs',
  requireAuth,
  requireRole(['SUPER_ADMIN']),
  async (_req: AuthRequest, res: Response) => {
    try {
      const rows = await db
        .select()
        .from(auditLogs)
        .orderBy(desc(auditLogs.createdAt))
        .limit(100);
      res.json({ logs: rows });
    } catch (error) {
      console.error('Fetch audit logs failed:', error);
      res.status(500).json({ error: 'Gagal memuat audit log.' });
    }
  },
);

// Full JSON Database Backup (SUPER_ADMIN only)
app.get(
  '/api/admin/backup',
  requireAuth,
  requireRole(['SUPER_ADMIN']),
  async (req: AuthRequest, res: Response) => {
    try {
      const [allUsers, allGuests, allVisits, allCategories, allPurposes, allDepts, settings] =
        await Promise.all([
          db
            .select({
              id: users.id,
              email: users.email,
              name: users.name,
              role: users.role,
              department: users.department,
              isActive: users.isActive,
            })
            .from(users),
          db.select().from(guests),
          db.select().from(guestVisits),
          db.select().from(guestCategories),
          db.select().from(visitPurposes),
          db.select().from(schoolDepartments),
          getSettingsRow(),
        ]);

      await logAudit({
        userId: req.appUser!.id,
        userEmail: req.appUser!.email,
        action: 'BACKUP_EXPORT',
        entityType: 'system',
        details: `Mengunduh backup JSON (${allVisits.length} kunjungan)`,
      });

      res.setHeader('Content-Type', 'application/json');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="lqbs-guestbook-backup-${getJakartaParts().dateKey}.json"`,
      );
      res.json({
        exportedAt: new Date().toISOString(),
        timezone: JAKARTA_TZ,
        settings,
        users: allUsers,
        guestCategories: allCategories,
        visitPurposes: allPurposes,
        schoolDepartments: allDepts,
        guests: allGuests,
        guestVisits: allVisits,
      });
    } catch (error) {
      console.error('Backup export failed:', error);
      res.status(500).json({ error: 'Gagal mengekspor backup database.' });
    }
  },
);

// Ensure unknown /api/* requests and uncaught API errors always return JSON instead of HTML
app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'Endpoint API tidak ditemukan.' });
});

app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error('Unhandled API error:', err);
  if (isTransientDbError(err)) {
    res.status(503).json({
      error: 'Database sedang bersiap dari mode siaga. Silakan coba kembali beberapa detik lagi.',
    });
    return;
  }
  res.status(500).json({ error: 'Terjadi kesalahan internal pada server.' });
});

// =========================================================================
// VITE DEV MIDDLEWARE / STATIC PRODUCTION SERVING
// =========================================================================

async function startServer() {
  const port = Number(process.env['PORT'] || 3000);
  const isProd = process.env['NODE_ENV'] === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`LQBS Digital Guest Book server running on http://0.0.0.0:${port}`);
  });
}

export { app };
export default app;

const isDirectRun =
  !process.env['VERCEL'] &&
  typeof process.argv[1] === 'string' &&
  (process.argv[1].endsWith('server.ts') || process.argv[1].endsWith('server.js'));

if (isDirectRun) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}
