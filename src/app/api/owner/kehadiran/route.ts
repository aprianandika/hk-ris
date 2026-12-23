import { papanHariIni, rekapUntukBulan } from '@/lib/hadir/data';
import { isIsoDate, isMonth, now, wibDate } from '@/lib/hadir/waktu';
import { jawab, ownerDari } from '@/lib/owner';

export const dynamic = 'force-dynamic';

/** ?tanggal=YYYY-MM-DD → papan satu hari; ?bulan=YYYY-MM → rekap bulanan. Boleh keduanya. */
export async function GET(req: Request): Promise<Response> {
  const s = await ownerDari(req);
  if (!s || s.user.mustChangePassword) return jawab({ error: 'Sesi berakhir' }, 401);
  const q = new URL(req.url).searchParams;
  const tanggal = q.get('tanggal');
  const bulan = q.get('bulan');
  const hariIni = wibDate(now());
  if ((tanggal && (!isIsoDate(tanggal) || tanggal > hariIni)) || (bulan && (!isMonth(bulan) || bulan > hariIni.slice(0, 7)))) return jawab({ error: 'Tanggal tidak valid' }, 400);
  const [papan, rekap] = await Promise.all([tanggal ? papanHariIni(tanggal) : null, bulan ? rekapUntukBulan(bulan) : null]);
  return jawab({
    hariIni,
    hari: papan && {
      tanggal: papan.tanggal,
      hitung: papan.hitung,
      orang: papan.baris.map((b) => ({
        id: b.karyawan.id,
        nama: b.karyawan.nama,
        jabatan: b.karyawan.jabatan,
        status: b.status,
        shift: b.absen?.shiftNama ?? (b.jadwal && b.jadwal !== 'bebas' ? b.jadwal.nama : null),
        shiftSelesai: b.absen?.shiftSelesai ?? null,
        masuk: b.absen?.masuk?.toISOString() ?? null,
        pulang: b.absen?.pulang?.toISOString() ?? null,
        telatMenit: b.absen?.telatMenit ?? 0,
      })),
    },
    bulan: rekap && {
      bulan: rekap.bulan,
      total: ringkas(rekap.total),
      perHari: rekap.perHari,
      orang: rekap.karyawan.map((k) => ({ id: k.id, nama: k.nama, jabatan: k.jabatan, ...ringkas(rekap.perKaryawan.get(k.id)) })),
    },
  });
}

function ringkas(r: import('@/lib/hadir/rekap').Rekap | undefined) {
  return { terjadwal: r?.terjadwal ?? 0, hadir: r?.hadir ?? 0, telat: r?.telat ?? 0, telatMenit: r?.telatMenit ?? 0, izin: (r?.izin ?? 0) + (r?.sakit ?? 0) + (r?.cuti ?? 0), alpa: r?.alpa ?? 0, persenHadir: r?.persenHadir ?? null };
}
