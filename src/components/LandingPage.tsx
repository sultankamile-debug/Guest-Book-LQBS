import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Clock,
  Mail,
  MapPin,
  Phone,
  QrCode,
  ClipboardCheck,
  ShieldCheck,
  FileText,
} from 'lucide-react';
import type { PublicConfig } from '../types.ts';
import { formatJakartaClock, formatJakartaDate } from '../lib/formatters.ts';
import { SchoolLogo } from './SchoolLogo.tsx';

const CAMPUS_HERO_IMG = '/src/assets/images/lqbs_campus_hero_1797834195639.jpg';
const RECEPTION_LOBBY_IMG = '/assets/aistudio/5BFC78C3-222C-4CF7-87CB-95B195A97C2C_L0_001-10_10_2026__17.30.36_9bb9f9be.jpg';

interface LandingPageProps {
  config: PublicConfig | null;
  onStartForm: () => void;
  onOpenScanner: () => void;
  onOpenPoster: () => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  config,
  onStartForm,
  onOpenScanner,
  onOpenPoster,
}) => {
  const [now, setNow] = useState(() => new Date());
  const [heroError, setHeroError] = useState(false);
  const [lobbyError, setLobbyError] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const settings = config?.settings;
  const schoolName = settings?.schoolName ?? "SMP IT Lampung Qur'anic Boarding School";
  const tagline = settings?.tagline ?? 'Pelayanan Ramah, Administrasi Mudah, Data Tertata.';
  const welcomeMessage =
    settings?.welcomeMessage ??
    "Selamat Datang di SMP IT Lampung Qur'anic Boarding School. Terima kasih telah berkunjung. Silakan isi buku tamu digital kami sebelum melakukan kunjungan.";
  const blessingMessage =
    settings?.blessingMessage ??
    'Semoga kunjungan Anda membawa keberkahan dan mempererat tali silaturahmi.';
  const address =
    settings?.address ??
    'Jl. Lintas Simpang Penawar - Rawajitu RT 002/002, Agung Dalem, Kec. Banjar Margo, Kab. Tulang Bawang, Lampung';
  const phone = settings?.phone ?? '+62 811-7973-1113';
  const email = settings?.email ?? 'lampungquranicboardingschool@gmail.com';
  const hours = settings?.operatingHours ?? 'Senin – Sabtu, 07.30 – 16.00 WIB';

  return (
    <div className="min-h-screen bg-[#FAFBF9]">
      {/* Hero Section with Campus Visual */}
      <section className="relative overflow-hidden bg-[#0B3F30]">
        {!heroError ? (
          <img
            src={CAMPUS_HERO_IMG}
            alt="Gedung dan lingkungan SMP IT Lampung Qur'anic Boarding School"
            referrerPolicy="no-referrer"
            onError={() => setHeroError(true)}
            className="absolute inset-0 h-full w-full object-cover object-center opacity-45"
          />
        ) : (
          <div className="pattern-islamic absolute inset-0 bg-gradient-to-br from-[#072B21] via-[#0B3F30] to-[#135D47]" />
        )}

        {/* Measured emerald-dark scrim for >= 4.5:1 text contrast */}
        <div
          className="absolute inset-0 bg-gradient-to-r from-[#06241B]/95 via-[#0B3F30]/82 to-[#0B3F30]/55"
          aria-hidden="true"
        />

        <div className="relative mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8 lg:py-24">
          <div className="grid items-stretch gap-10 lg:grid-cols-12 lg:gap-12">
            {/* Primary Hero Narrative */}
            <div className="flex flex-col justify-center lg:col-span-8">
              <div className="mb-6 flex items-center gap-4">
                <SchoolLogo
                  src={settings?.logoUrl}
                  alt={`Logo ${schoolName}`}
                  size="lg"
                  className="border-[#B88A2E]/60 bg-white shadow-sm"
                />
                <div className="min-w-0">
                  <p className="text-sm font-medium tracking-wide text-[#E8CF8A]">
                    {schoolName}
                  </p>
                  <p className="mt-0.5 text-xs text-white/75">{tagline}</p>
                </div>
              </div>

              <h1 className="font-display text-4xl font-semibold leading-[1.08] tracking-tight text-white sm:text-5xl lg:text-6xl">
                Buku Tamu Digital
              </h1>

              <p className="mt-5 max-w-2xl text-base leading-relaxed text-white/90 sm:text-lg">
                {welcomeMessage}
              </p>

              {/* Live Date & Time */}
              <div className="mt-7 flex flex-wrap items-center gap-x-4 gap-y-2 border-y border-white/15 py-3.5 text-sm text-white/90">
                <span className="inline-flex items-center gap-2">
                  <Clock className="h-4 w-4 text-[#E8CF8A]" aria-hidden="true" />
                  <span className="font-mono font-medium tabular-nums text-[#E8CF8A]">
                    {formatJakartaClock(now)}
                  </span>
                </span>
                <span className="text-white/35" aria-hidden="true">
                  ·
                </span>
                <span>{formatJakartaDate(now)}</span>
                <span className="text-white/35" aria-hidden="true">
                  ·
                </span>
                <span className="text-white/75">Asia/Jakarta</span>
              </div>

              {/* Primary Actions */}
              <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
                <button
                  type="button"
                  onClick={onStartForm}
                  className="inline-flex min-h-[52px] items-center justify-center gap-2.5 rounded-xl bg-[#C9A048] px-7 py-3.5 text-sm font-semibold text-[#0B291F] transition-colors hover:bg-[#D8B25D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:text-base whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>ISI BUKU TAMU</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={onOpenScanner}
                  className="inline-flex min-h-[52px] items-center justify-center gap-2.5 rounded-xl border border-white/35 bg-white/10 px-6 py-3.5 text-sm font-semibold text-white backdrop-blur-xs transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E8CF8A] sm:text-base whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <QrCode className="h-4 w-4 text-[#E8CF8A]" aria-hidden="true" />
                  <span>SCAN QR CODE</span>
                </button>
              </div>
            </div>

            {/* Right Column: Institutional Reception Quick Info */}
            <div className="flex flex-col justify-end lg:col-span-4">
              <div className="rounded-2xl border border-white/15 bg-[#082E23]/80 p-6 text-white backdrop-blur-sm">
                <p className="font-display text-lg font-medium text-[#E8CF8A]">
                  Panduan Singkat Tamu
                </p>
                <ol className="mt-4 space-y-3.5 text-sm leading-relaxed text-white/85">
                  <li className="flex gap-3">
                    <span className="font-mono text-xs font-semibold text-[#E8CF8A] mt-0.5">
                      01
                    </span>
                    <span>Tekan tombol Isi Buku Tamu atau scan QR Code di meja resepsionis.</span>
                  </li>
                  <li className="flex gap-3">
                    <span className="font-mono text-xs font-semibold text-[#E8CF8A] mt-0.5">
                      02
                    </span>
                    <span>Lengkapi identitas diri, kategori, tujuan, dan orang yang ingin ditemui.</span>
                  </li>
                  <li className="flex gap-3">
                    <span className="font-mono text-xs font-semibold text-[#E8CF8A] mt-0.5">
                      03
                    </span>
                    <span>Simpan atau cetak bukti kunjungan bernomor otomatis LQBS sebelum masuk.</span>
                  </li>
                </ol>
                <div className="mt-6 border-t border-white/15 pt-4">
                  <button
                    type="button"
                    onClick={onOpenPoster}
                    className="inline-flex items-center gap-2 text-xs font-medium text-[#E8CF8A] transition-colors hover:text-white cursor-pointer"
                  >
                    <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Lihat & cetak poster QR Code resepsionis</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Operational Utility Strip */}
      <section className="border-b border-[#E2E7E3] bg-white">
        <div className="mx-auto grid max-w-6xl gap-4 px-4 py-5 text-sm sm:grid-cols-2 sm:px-6 lg:grid-cols-4 lg:gap-6 lg:px-8">
          <div className="flex items-start gap-3">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#0B3F30]" aria-hidden="true" />
            <div>
              <p className="text-xs font-medium text-[#52615C]">Alamat Sekolah</p>
              <p className="mt-0.5 text-[#16231F] leading-snug">{address}</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#0B3F30]" aria-hidden="true" />
            <div>
              <p className="text-xs font-medium text-[#52615C]">Jam Operasional</p>
              <p className="mt-0.5 text-[#16231F] tabular-nums">{hours}</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <Phone className="mt-0.5 h-4 w-4 shrink-0 text-[#0B3F30]" aria-hidden="true" />
            <div>
              <p className="text-xs font-medium text-[#52615C]">Telepon & WhatsApp</p>
              <p className="mt-0.5 text-[#16231F] tabular-nums">{phone}</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <Mail className="mt-0.5 h-4 w-4 shrink-0 text-[#0B3F30]" aria-hidden="true" />
            <div>
              <p className="text-xs font-medium text-[#52615C]">Email Resmi</p>
              <p className="mt-0.5 break-all text-[#16231F]">{email}</p>
            </div>
          </div>
        </div>
      </section>

      {/* Welcome Hospitality Section */}
      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
        <div className="grid items-stretch gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="lg:col-span-6">
            <div className="relative h-full min-h-[280px] overflow-hidden rounded-2xl border border-[#E2E7E3] bg-[#E9F2EE]">
              {!lobbyError ? (
                <img
                  src={RECEPTION_LOBBY_IMG}
                  alt="Gedung sekolah SMP IT Lampung Qur'anic Boarding School"
                  referrerPolicy="no-referrer"
                  onError={() => setLobbyError(true)}
                  className="h-full w-full object-cover object-center"
                />
              ) : (
                <div className="pattern-islamic flex h-full w-full items-center justify-center p-10 text-center text-[#0B3F30]">
                  <p className="font-display text-2xl">{schoolName}</p>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-col justify-center lg:col-span-6">
            <p className="text-xs font-semibold tracking-wider text-[#B88A2E]">
              Layanan Resepsionis Terintegrasi
            </p>
            <h2 className="mt-2 font-display text-3xl font-semibold leading-tight text-[#0B3F30] sm:text-4xl">
              {tagline}
            </h2>
            <p className="mt-4 text-base leading-relaxed text-[#52615C]">
              Seluruh kunjungan orang tua/wali santri, calon wali santri, dinas pendidikan,
              mitra kerja sama, yayasan, dan masyarakat umum dicatat secara rapi, aman, dan
              otomatis terarsip dalam sistem sekolah.
            </p>

            <div className="mt-8 grid gap-5 border-t border-[#E2E7E3] pt-6 sm:grid-cols-3">
              <div>
                <ClipboardCheck className="h-5 w-5 text-[#0B3F30]" aria-hidden="true" />
                <p className="mt-2 text-sm font-semibold text-[#16231F]">Nomor Otomatis</p>
                <p className="mt-1 text-xs leading-relaxed text-[#52615C]">
                  Bukti kunjungan berurutan tanpa duplikasi setiap tahun.
                </p>
              </div>
              <div>
                <ShieldCheck className="h-5 w-5 text-[#0B3F30]" aria-hidden="true" />
                <p className="mt-2 text-sm font-semibold text-[#16231F]">Privasi Terjaga</p>
                <p className="mt-1 text-xs leading-relaxed text-[#52615C]">
                  Tamu hanya dapat melihat bukti kunjungannya sendiri.
                </p>
              </div>
              <div>
                <FileText className="h-5 w-5 text-[#0B3F30]" aria-hidden="true" />
                <p className="mt-2 text-sm font-semibold text-[#16231F]">Laporan Tertata</p>
                <p className="mt-1 text-xs leading-relaxed text-[#52615C]">
                  Siap diekspor ke PDF dan Excel untuk arsip administrasi.
                </p>
              </div>
            </div>

            {/* Blessing Quote */}
            <blockquote className="mt-8 border-y border-[#B88A2E]/35 py-4 font-display text-lg italic leading-relaxed text-[#0B3F30]">
              “{blessingMessage}”
            </blockquote>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[#E2E7E3] bg-white">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-4 py-8 text-sm text-[#52615C] sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <SchoolLogo src={settings?.logoUrl} size="sm" />
            <div>
              <p className="font-semibold text-[#16231F]">{schoolName}</p>
              <p className="text-xs text-[#52615C]">LQBS Digital Guest Book</p>
            </div>
          </div>
          <p className="text-xs text-[#52615C]">
            © {new Date().getFullYear()} {schoolName}. Hak cipta dilindungi.
          </p>
        </div>
      </footer>
    </div>
  );
};
