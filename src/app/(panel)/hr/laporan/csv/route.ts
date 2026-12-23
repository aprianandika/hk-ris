import { absenAntara, audit } from '@/lib/db/repo';
import { toCsv } from '@/lib/csv/csv';
import { csvResponse } from '@/lib/csv/response';
import { rekapUntukBulan } from '@/lib/hadir/data';
import { isMonth, now, wibDate, wibTime } from '@/lib/hadir/waktu';
import { can, currentUser } from '@/lib/session';

export const dynamic = 'force-dynamic';

const notFound = () => new Response('Not found', { status: 404 });

/** CSV rekap bulanan per karyawan (bawaan) atau detail harian (?jenis=detail). Tanpa foto/koordinat. */
export async function GET(req: Request): Promise<Response> {
  const user = await currentUser();
  if (!user || !can(user, 'hr.lihat')) return notFound();
  const url = new URL(req.url);
  const hariIni = wibDate(now());
  const bulanRaw = url.searchParams.get('bulan') ?? '';
  const bulan = isMonth(bulanRaw) && bulanRaw <= hariIni.slice(0, 7) ? bulanRaw : hariIni.slice(0, 7);
  const rekap = await rekapUntukBulan(bulan);
  const nama = new Map(rekap.karyawan.map((k) => [k.id, k]));

  if (url.searchParams.get('jenis') === 'detail') {
    const t = rekap.perHari.map((h) => h.tanggal);
    const absen = (await absenAntara(t[0]!, t[t.length - 1]!)).filter((a) => nama.has(a.karyawanId));
    const csv = toCsv(absen, [
      { header: 'Tanggal', value: (a) => a.tanggal },
      { header: 'NIK', value: (a) => nama.get(a.karyawanId)?.nik },
      { header: 'Nama', value: (a) => nama.get(a.karyawanId)?.nama },
      { header: 'Jabatan', value: (a) => nama.get(a.karyawanId)?.jabatan },
      { header: 'Shift', value: (a) => (a.shiftNama ? `${a.shiftNama} ${a.shiftMulai}-${a.shiftSelesai}` : a.masuk ? 'Lembur' : '') },
      { header: 'Masuk', value: (a) => (a.masuk ? wibTime(a.masuk) : '') },
      { header: 'Pulang', value: (a) => (a.pulang ? wibTime(a.pulang) : '') },
      { header: 'Status masuk', value: (a) => (a.statusMasuk === 'libur' ? 'lembur' : (a.statusMasuk ?? '')) },
      { header: 'Telat (menit)', value: (a) => a.telatMenit },
      { header: 'Status pulang', value: (a) => (a.statusPulang === 'libur' ? 'lembur' : a.statusPulang === 'long' ? 'long shift' : (a.statusPulang ?? '')) },
      { header: 'Pulang cepat (menit)', value: (a) => a.cepatMenit },
      { header: 'Jarak masuk (m)', value: (a) => a.masukJarakM ?? '' },
      { header: 'Dikoreksi HR', value: (a) => (a.dikoreksiOleh ? a.alasanKoreksi ?? 'ya' : '') },
    ]);
    await audit(user.id, 'laporan.unduh', `detail ${bulan}`);
    return csvResponse(`absensi-harian-hutan-kertas-${bulan}.csv`, csv);
  }

  const rows = rekap.karyawan.map((k) => ({ k, r: rekap.perKaryawan.get(k.id)! }));
  const csv = toCsv(rows, [
    { header: 'NIK', value: (x) => x.k.nik },
    { header: 'Nama', value: (x) => x.k.nama },
    { header: 'Jabatan', value: (x) => x.k.jabatan },
    { header: 'Hari terjadwal', value: (x) => x.r.terjadwal },
    { header: 'Hadir', value: (x) => x.r.hadir },
    { header: 'Tepat waktu', value: (x) => x.r.tepat },
    { header: 'Telat (kali)', value: (x) => x.r.telat },
    { header: 'Telat (menit)', value: (x) => x.r.telatMenit },
    { header: 'Pulang cepat (kali)', value: (x) => x.r.pulangCepat },
    { header: 'Pulang cepat (menit)', value: (x) => x.r.pulangCepatMenit },
    { header: 'Tidak absen pulang', value: (x) => x.r.tanpaPulang },
    { header: 'Tanpa keterangan', value: (x) => x.r.alpa },
    { header: 'Izin', value: (x) => x.r.izin },
    { header: 'Sakit', value: (x) => x.r.sakit },
    { header: 'Cuti', value: (x) => x.r.cuti },
    { header: 'Long shift (kali)', value: (x) => x.r.longShift },
    { header: 'Lembur (hari)', value: (x) => x.r.masukLibur },
    { header: 'Lembur (menit)', value: (x) => x.r.lemburMenit },
    { header: 'Jam kerja (menit)', value: (x) => x.r.menitKerja },
    { header: 'Kehadiran (%)', value: (x) => x.r.persenHadir ?? '' },
  ]);
  await audit(user.id, 'laporan.unduh', `rekap ${bulan}`);
  return csvResponse(`rekap-kehadiran-hutan-kertas-${bulan}.csv`, csv);
}
