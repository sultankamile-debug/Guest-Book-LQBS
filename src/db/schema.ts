import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

// 1. users — Akun Admin, Petugas TU, dan Pimpinan / Kepala Sekolah
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').unique(), // Firebase Auth UID (null until first Google sign-in for pre-invited staff)
  username: text('username'), // Optional login username (uniqueness enforced in API routes)
  passwordHash: text('password_hash'), // Server-side scrypt hash (salt:hash), never returned to client
  email: text('email').notNull().unique(),
  name: text('name').notNull(),
  role: text('role').notNull().default('ADMIN_TU'), // SUPER_ADMIN | ADMIN_TU | KEPALA_SEKOLAH
  phone: text('phone').notNull().default(''),
  department: text('department').notNull().default('Tata Usaha'),
  isActive: boolean('is_active').notNull().default(true),
  lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

// 1b. user_sessions — Sesi login kata sandi yang tersimpan sebagai hash SHA-256
export const userSessions = pgTable(
  'user_sessions',
  {
    id: serial('id').primaryKey(),
    tokenHash: text('token_hash').notNull().unique(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_user_sessions_user').on(table.userId)],
);

// 2. guests — Identitas tamu (satu tamu dapat berkunjung berkali-kali)
export const guests = pgTable(
  'guests',
  {
    id: serial('id').primaryKey(),
    fullName: text('full_name').notNull(),
    gender: text('gender').notNull(), // Laki-laki | Perempuan
    whatsapp: text('whatsapp').notNull(),
    institution: text('institution').notNull().default('-'),
    address: text('address').notNull(),
    email: text('email').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_guests_whatsapp').on(table.whatsapp),
    index('idx_guests_name').on(table.fullName),
  ],
);

// 3. guest_categories — Master kategori tamu
export const guestCategories = pgTable('guest_categories', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  description: text('description').notNull().default(''),
  sortOrder: integer('sort_order').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

// 4. visit_purposes — Master tujuan kunjungan
export const visitPurposes = pgTable('visit_purposes', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  description: text('description').notNull().default(''),
  sortOrder: integer('sort_order').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

// 5. school_departments — Master bagian / unit sekolah
export const schoolDepartments = pgTable('school_departments', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  headName: text('head_name').notNull().default(''),
  whatsappNumber: text('whatsapp_number').notNull().default(''),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

// 6. guest_visits — Transaksi kunjungan tamu (Check-In & Check-Out)
export const guestVisits = pgTable(
  'guest_visits',
  {
    id: serial('id').primaryKey(),
    visitNumber: text('visit_number').notNull().unique(), // e.g., LQBS/BT/2026/0001
    visitYear: integer('visit_year').notNull(),
    sequenceNumber: integer('sequence_number').notNull(),
    guestId: integer('guest_id')
      .references(() => guests.id, { onDelete: 'restrict' })
      .notNull(),
    categoryId: integer('category_id')
      .references(() => guestCategories.id, { onDelete: 'restrict' })
      .notNull(),
    purposeId: integer('purpose_id')
      .references(() => visitPurposes.id, { onDelete: 'restrict' })
      .notNull(),
    departmentId: integer('department_id').references(() => schoolDepartments.id, {
      onDelete: 'set null',
    }),
    personToMeet: text('person_to_meet').notNull(),
    departmentName: text('department_name').notNull().default(''),
    notes: text('notes').notNull().default(''),
    partySize: integer('party_size').notNull().default(1),
    photoDataUrl: text('photo_data_url').notNull().default(''),
    visitDate: text('visit_date').notNull(), // YYYY-MM-DD in Asia/Jakarta
    checkInTime: timestamp('check_in_time', { withTimezone: true }).defaultNow().notNull(),
    checkOutTime: timestamp('check_out_time', { withTimezone: true }),
    durationMinutes: integer('duration_minutes'),
    status: text('status').notNull().default('SEDANG BERKUNJUNG'), // SEDANG BERKUNJUNG | SELESAI BERKUNJUNG
    receiptToken: text('receipt_token').notNull().unique(),
    checkedOutByUserId: integer('checked_out_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_visits_date').on(table.visitDate),
    index('idx_visits_status').on(table.status),
    index('idx_visits_year_seq').on(table.visitYear, table.sequenceNumber),
  ],
);

// 7. notifications — Notifikasi tamu baru & status WhatsApp
export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  visitId: integer('visit_id')
    .references(() => guestVisits.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  message: text('message').notNull(),
  guestName: text('guest_name').notNull(),
  purposeName: text('purpose_name').notNull(),
  personToMeet: text('person_to_meet').notNull(),
  whatsappStatus: text('whatsapp_status').notNull().default('TIDAK_AKTIF'), // TIDAK_AKTIF | TERKIRIM | GAGAL | MENUNGGU_KONFIGURASI
  isRead: boolean('is_read').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

// 8. application_settings — Pengaturan identitas, nomor kunjungan, QR, notifikasi
export const applicationSettings = pgTable('application_settings', {
  id: serial('id').primaryKey(),
  schoolName: text('school_name')
    .notNull()
    .default("SMP IT Lampung Qur'anic Boarding School"),
  schoolShortName: text('school_short_name').notNull().default('LQBS'),
  tagline: text('tagline')
    .notNull()
    .default('Pelayanan Ramah, Administrasi Mudah, Data Tertata.'),
  logoUrl: text('logo_url')
    .notNull()
    .default('/assets/aistudio/Screenshot_2025-07-05_091823_bfdd41cb.png'),
  address: text('address')
    .notNull()
    .default(
      'Jl. Lintas Simpang Penawar - Rawajitu RT 002/002, Agung Dalem, Kec. Banjar Margo, Kab. Tulang Bawang, Lampung',
    ),
  phone: text('phone').notNull().default('+62 811-7973-1113'),
  whatsapp: text('whatsapp').notNull().default('6281179731113'),
  email: text('email').notNull().default('lampungquranicboardingschool@gmail.com'),
  operatingHours: text('operating_hours')
    .notNull()
    .default('Senin – Sabtu, 07.30 – 16.00 WIB'),
  principalName: text('principal_name')
    .notNull()
    .default('Ust. H. Ahmad Fauzi, S.Pd.I., M.Pd.'),
  receptionistName: text('receptionist_name')
    .notNull()
    .default('Petugas Tata Usaha'),
  visitNumberPrefix: text('visit_number_prefix').notNull().default('LQBS/BT'),
  visitNumberSeparator: text('visit_number_separator').notNull().default('/'),
  visitNumberPadding: integer('visit_number_padding').notNull().default(4),
  welcomeMessage: text('welcome_message')
    .notNull()
    .default(
      "Selamat Datang di SMP IT Lampung Qur'anic Boarding School. Terima kasih telah berkunjung. Silakan isi buku tamu digital kami sebelum melakukan kunjungan.",
    ),
  blessingMessage: text('blessing_message')
    .notNull()
    .default(
      'Semoga kunjungan Anda membawa keberkahan dan mempererat tali silaturahmi.',
    ),
  thankYouMessage: text('thank_you_message')
    .notNull()
    .default(
      'TERIMA KASIH TELAH MENGISI BUKU TAMU DIGITAL LQBS. Silakan tunjukkan bukti kunjungan ini kepada petugas resepsionis atau keamanan.',
    ),
  enableGuestPhoto: boolean('enable_guest_photo').notNull().default(true),
  enableWhatsappNotif: boolean('enable_whatsapp_notif').notNull().default(false),
  qrTargetUrl: text('qr_target_url').notNull().default(''),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

// 9. audit_logs — Rekam jejak perubahan data & aktivitas admin
export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  userEmail: text('user_email').notNull().default('system'),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id').notNull().default(''),
  details: text('details').notNull().default(''),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

// Drizzle Relations
export const guestsRelations = relations(guests, ({ many }) => ({
  visits: many(guestVisits),
}));

export const guestCategoriesRelations = relations(guestCategories, ({ many }) => ({
  visits: many(guestVisits),
}));

export const visitPurposesRelations = relations(visitPurposes, ({ many }) => ({
  visits: many(guestVisits),
}));

export const schoolDepartmentsRelations = relations(schoolDepartments, ({ many }) => ({
  visits: many(guestVisits),
}));

export const guestVisitsRelations = relations(guestVisits, ({ one, many }) => ({
  guest: one(guests, { fields: [guestVisits.guestId], references: [guests.id] }),
  category: one(guestCategories, {
    fields: [guestVisits.categoryId],
    references: [guestCategories.id],
  }),
  purpose: one(visitPurposes, {
    fields: [guestVisits.purposeId],
    references: [visitPurposes.id],
  }),
  department: one(schoolDepartments, {
    fields: [guestVisits.departmentId],
    references: [schoolDepartments.id],
  }),
  checkedOutBy: one(users, {
    fields: [guestVisits.checkedOutByUserId],
    references: [users.id],
  }),
  notifications: many(notifications),
}));

export const notificationsRelations = relations(notifications, ({ one }) => ({
  visit: one(guestVisits, {
    fields: [notifications.visitId],
    references: [guestVisits.id],
  }),
}));

export const auditLogsRelations = relations(auditLogs, ({ one }) => ({
  user: one(users, { fields: [auditLogs.userId], references: [users.id] }),
}));
