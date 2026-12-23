import type { Absen, Izin } from '@/lib/db/repo';
import type { Tone } from '@/lib/format';
import type { JadwalHari } from './aturan';
import { durasi } from './waktu';

/** Label dan warna satu hari di riwayat karyawan; dipakai kalender dan daftar supaya selalu sama. */
export function ringkasHari(h: { tanggal: string; hariIni: string; absen?: Absen; izin?: Izin; jadwal: JadwalHari }): { label: string; tone: Tone } {
  const a = h.absen;
  if (a?.masuk) {
    if (a.statusMasuk === 'telat') return { label: `Telat ${durasi(a.telatMenit)}`, tone: 'warn' };
    if (a.statusMasuk === 'libur') return { label: 'Lembur', tone: 'info' };
    if (a.statusPulang === 'long') return { label: 'Long shift', tone: 'info' };
    return { label: 'Tepat waktu', tone: 'good' };
  }
  if (h.izin) return { label: h.izin.jenis[0]!.toUpperCase() + h.izin.jenis.slice(1), tone: 'info' };
  if (!h.jadwal) return { label: 'Libur', tone: 'neutral' };
  if (h.tanggal >= h.hariIni) return { label: 'Belum absen', tone: 'neutral' };
  return { label: 'Tidak absen', tone: 'bad' };
}
