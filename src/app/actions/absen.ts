'use server';

// Absen masuk/pulang karyawan. Semua pemeriksaan diulang di server: lokasi (geofence + akurasi),
// foto (JPEG live dari kamera, ukuran wajar), jendela shift, dan sekali masuk/pulang per hari.
// Jam selalu dari server, bukan dari HP.

import { revalidatePath } from 'next/cache';
import { cekLokasi, jendelaMasuk, shiftEfektif, statusMasuk, statusPulang, toE6 } from '@/lib/hadir/aturan';
import { bersihkanFoto } from '@/lib/hadir/data';
import { addDays, now, wibDate, wibTime } from '@/lib/hadir/waktu';
import { actor, done, fail, isState, type FormState } from '@/lib/forms';
import { CONSENT_VERSION } from '@/lib/types';

const FOTO_MIN = 2_000;
const FOTO_MAX = 400_000;

async function bacaFoto(form: FormData): Promise<Buffer | string> {
  const f = form.get('foto');
  if (!(f instanceof File) || f.size === 0) return 'Ambil selfie dulu sebelum absen';
  if (f.size < FOTO_MIN || f.size > FOTO_MAX) return 'Ukuran foto tidak wajar; ambil ulang selfie';
  const buf = Buffer.from(await f.arrayBuffer());
  if (!(buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff)) return 'Format foto harus JPEG dari kamera';
  return buf;
}

function bacaPosisi(form: FormData): { lat: number; lng: number; akurasi: number } | string {
  const lat = Number(form.get('lat'));
  const lng = Number(form.get('lng'));
  const akurasi = Number(form.get('akurasi'));
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 30 || Math.abs(lng) > 180) return 'Lokasi belum terbaca. Izinkan akses lokasi lalu coba lagi.';
  if (!Number.isFinite(akurasi) || akurasi <= 0) return 'Akurasi lokasi tidak terbaca';
  return { lat, lng, akurasi };
}

const pesanLokasi = (cek: ReturnType<typeof cekLokasi>, radius: number, maks: number): string | undefined => {
  if (cek.ok) return undefined;
  if (cek.alasan === 'akurasi')
    return `Sinyal GPS kurang akurat (±${cek.akurasiM} m, batas ${maks} m). Pindah ke tempat terbuka, nyalakan mode akurasi tinggi, lalu coba lagi.`;
  return `Anda di luar area absen: ${cek.jarakM.toLocaleString('id-ID')} m dari titik Hutan Kertas (batas ${radius} m).`;
};

export async function absen(_prev: FormState, form: FormData): Promise<FormState> {
  const user = await actor('absen');
  if (isState(user)) return user;
  const repo = await import('@/lib/db/repo');
  const { transaction } = await import('@/lib/db/pool');
  if (!(await repo.sudahSetuju(user.id, CONSENT_VERSION))) return fail('Setujui pemberitahuan privasi dulu');
  const emp = await repo.karyawanByUser(user.id);
  if (!emp || !emp.aktif) return fail('Akun Anda belum terhubung ke data karyawan aktif. Hubungi HR.');

  const jenis = form.get('jenis') === 'pulang' ? 'pulang' : 'masuk';
  const pos = bacaPosisi(form);
  if (typeof pos === 'string') return fail(pos);
  const foto = await bacaFoto(form);
  if (typeof foto === 'string') return fail(foto);

  const { lokasi } = await repo.getPengaturan();
  const titik = { latE6: toE6(pos.lat), lngE6: toE6(pos.lng) };
  const cek = cekLokasi(lokasi, titik, pos.akurasi);
  const salahLokasi = pesanLokasi(cek, lokasi.radiusM, lokasi.akurasiMaksM);
  if (salahLokasi) return fail(salahLokasi);
  const catat = { ...titik, akurasiM: Math.round(pos.akurasi), jarakM: cek.jarakM };

  const saat = now();
  const tanggal = wibDate(saat);
  let pesan: string;

  if (jenis === 'masuk') {
    const ada = await repo.absenHari(emp.id, tanggal);
    if (ada?.masuk) return fail(`Anda sudah absen masuk hari ini pukul ${wibTime(ada.masuk)}.`);
    const [shifts, pengecualian] = await Promise.all([repo.listShifts(), repo.pengecualianAntara(tanggal, tanggal)]);
    const shift = shiftEfektif(emp, tanggal, pengecualian.get(emp.id), new Map(shifts.map((s) => [s.id, s])));
    if (shift) {
      const j = jendelaMasuk(tanggal, shift, saat);
      if (!j.ok && j.alasan === 'belum') return fail(`Absen masuk shift ${shift.nama} baru dibuka pukul ${wibTime(j.bukaPukul)}.`);
      if (!j.ok) return fail(`Shift ${shift.nama} hari ini sudah selesai. Minta HR mencatat kehadiran Anda.`);
    }
    const st = statusMasuk(tanggal, shift, saat);
    try {
      await transaction(async (c) => {
        const fotoId = await repo.simpanFoto(emp.id, foto, saat, c);
        await repo.insertMasuk(emp.id, tanggal, shift, saat, { ...catat, fotoId }, st, c);
      });
    } catch (err) {
      if ((err as { code?: string }).code === 'ER_DUP_ENTRY') return fail('Absen masuk hari ini sudah tercatat (atau sudah dicatat HR).');
      throw err;
    }
    pesan =
      st.status === 'telat'
        ? `Absen masuk tercatat pukul ${wibTime(saat)} — telat ${st.telatMenit} menit.`
        : st.status === 'libur'
          ? `Absen masuk tercatat pukul ${wibTime(saat)} (hari ini jadwal Anda libur).`
          : `Absen masuk tercatat pukul ${wibTime(saat)}. Selamat bekerja!`;
  } else {
    // Shift lewat tengah malam: absen pulang bisa jatuh di tanggal berikutnya.
    const terbuka = await repo.absenTerbuka(emp.id, new Date(saat.getTime() - 20 * 3_600_000));
    if (!terbuka) {
      const hariIni = await repo.absenHari(emp.id, tanggal);
      if (hariIni?.pulang) return fail(`Anda sudah absen pulang hari ini pukul ${wibTime(hariIni.pulang)}.`);
      return fail('Belum ada absen masuk yang bisa ditutup. Absen masuk dulu, atau hubungi HR.');
    }
    const snap =
      terbuka.shiftMulai && terbuka.shiftSelesai ? { mulai: terbuka.shiftMulai, selesai: terbuka.shiftSelesai, toleransiMenit: terbuka.shiftToleransi ?? 0 } : null;
    const st = statusPulang(terbuka.tanggal, snap, saat);
    let ok = false;
    await transaction(async (c) => {
      const fotoId = await repo.simpanFoto(emp.id, foto, saat, c);
      ok = await repo.updatePulang(terbuka.id, saat, { ...catat, fotoId }, st, c);
      if (!ok) throw new Error('sudah-pulang');
    }).catch((err: unknown) => {
      if (!(err instanceof Error && err.message === 'sudah-pulang')) throw err;
    });
    if (!ok) return fail('Absen pulang sudah tercatat.');
    pesan =
      st.status === 'cepat'
        ? `Absen pulang tercatat pukul ${wibTime(saat)} — ${st.cepatMenit} menit sebelum jam pulang.`
        : `Absen pulang tercatat pukul ${wibTime(saat)}. Terima kasih, hati-hati di jalan!`;
    if (terbuka.tanggal === addDays(tanggal, -1)) pesan += ' (menutup shift kemarin)';
  }

  await bersihkanFoto().catch((err: unknown) => console.error('[HK-RIS] Pembersihan foto gagal:', err));
  revalidatePath('/absen');
  revalidatePath('/riwayat');
  return done(`${pesan} Jarak ${cek.jarakM} m dari titik.`);
}
