'use server';

// Impor Template-Data-HK-RIS.xlsx: shift, pengaturan, karyawan, akun HR. Validasi dulu
// seluruh file; bila ada satu masalah, tidak ada yang ditulis. Data yang sudah ada (NIK/
// nama shift sama) tidak diduplikasi, sehingga file yang sama aman diunggah ulang.

import { revalidatePath } from 'next/cache';
import { toE6 } from '@/lib/hadir/aturan';
import { bacaTemplate } from '@/lib/impor/template';
import { bacaXlsx } from '@/lib/impor/xlsx';
import type { ImporState, Kredensial } from '@/lib/impor/state';
import { currentUser, can } from '@/lib/session';

// Batas body server action bawaan Next = 1 MB; template terisi ±20–60 KB.
const MAX_BYTES = 900 * 1024;
const gagal = (...errors: string[]): ImporState => ({ ok: false, errors });

export async function imporData(_prev: ImporState, form: FormData): Promise<ImporState> {
  const user = await currentUser();
  if (!user) return gagal('Sesi berakhir, silakan masuk lagi');
  if (!can(user, 'hr.ubah')) return gagal('Anda tidak berwenang melakukan ini');
  const repo = await import('@/lib/db/repo');
  const auth = await import('@/lib/db/auth');

  const f = form.get('file');
  if (!(f instanceof File) || f.size === 0) return gagal('Pilih file template yang sudah diisi (.xlsx)');
  if (f.size > MAX_BYTES) return gagal('File terlalu besar (maks. 900 KB). Hapus sheet/gambar tambahan dari file.');
  if (!/\.xlsx$/i.test(f.name)) return gagal('Format harus .xlsx (Excel). Dari Google Sheets: File → Download → Microsoft Excel.');

  let hasil;
  try {
    hasil = bacaTemplate(bacaXlsx(Buffer.from(await f.arrayBuffer())));
  } catch (err) {
    return gagal(`File tidak bisa dibaca: ${err instanceof Error ? err.message : String(err)}`);
  }
  const masalah = [...hasil.masalah];
  // Akun HR hanya boleh dibuat Superadmin — juga lewat impor.
  if (hasil.akun.length > 0 && !can(user, 'pengguna.kelola')) {
    masalah.push(`Sheet "Akun HR" berisi ${hasil.akun.length} baris, padahal hanya Superadmin yang boleh membuat akun HR. Kosongkan sheet itu, atau minta Superadmin yang mengunggah.`);
  }

  // Cocokkan nama shift karyawan dengan shift di file atau yang sudah ada di aplikasi.
  const adaShift = await repo.listShifts();
  const namaShift = new Set([...adaShift.map((s) => s.nama.toLowerCase()), ...hasil.shifts.map((s) => s.nama.toLowerCase())]);
  for (const k of hasil.karyawan) if (k.shift && !namaShift.has(k.shift.toLowerCase())) masalah.push(`Karyawan baris ${k.baris}: shift "${k.shift}" tidak ada di sheet Shift`);

  // Email login karyawan baru harus belum dipakai akun lain.
  const adaKaryawan = await repo.listKaryawan({ termasukNonaktif: true });
  const nikAda = new Set(adaKaryawan.map((k) => k.nik));
  for (const k of hasil.karyawan) {
    if (nikAda.has(k.nik)) continue;
    if (k.email && (await auth.userByUsername(k.email))) masalah.push(`Karyawan baris ${k.baris}: email ${k.email} sudah dipakai akun lain`);
  }
  // Akun HR menempel ke karyawan: NIK harus dikenal.
  const kByNik = new Map(adaKaryawan.map((k) => [k.nik, k]));
  const akunBaruList = hasil.akun.filter((a) => !kByNik.get(a.nik)?.hr);
  for (const a of akunBaruList) {
    const k = kByNik.get(a.nik);
    if (!k && !hasil.karyawan.some((x) => x.nik === a.nik)) masalah.push(`Akun HR baris ${a.baris}: NIK ${a.nik} tidak ada di sheet Karyawan maupun di aplikasi`);
    if (k && (!k.aktif || !k.userId)) masalah.push(`Akun HR baris ${a.baris}: karyawan ${a.nik} nonaktif atau tanpa akun login`);
  }
  if (masalah.length) return gagal(`Belum ada data yang disimpan. Perbaiki ${masalah.length} masalah berikut lalu unggah ulang:`, ...masalah.slice(0, 40), ...(masalah.length > 40 ? [`…dan ${masalah.length - 40} lainnya`] : []));

  const ringkasan: string[] = [];
  const kredensial: Kredensial[] = [];

  // 1. Shift (tambah baru / perbarui jam yang berubah)
  let shiftBaru = 0;
  let shiftUbah = 0;
  for (const s of hasil.shifts) {
    const ada = adaShift.find((x) => x.nama.toLowerCase() === s.nama.toLowerCase());
    if (!ada) {
      await repo.saveShift({ nama: s.nama, mulai: s.mulai, selesai: s.selesai, toleransiMenit: s.toleransiMenit, aktif: true });
      shiftBaru++;
    } else if (ada.mulai !== s.mulai || ada.selesai !== s.selesai || ada.toleransiMenit !== s.toleransiMenit || !ada.aktif) {
      await repo.saveShift({ nama: ada.nama, mulai: s.mulai, selesai: s.selesai, toleransiMenit: s.toleransiMenit, aktif: true }, ada.id);
      shiftUbah++;
    }
  }
  ringkasan.push(`Shift: ${shiftBaru} baru, ${shiftUbah} diperbarui, ${hasil.shifts.length - shiftBaru - shiftUbah} tetap.`);
  const shiftId = new Map((await repo.listShifts()).map((s) => [s.nama.toLowerCase(), s.id]));

  // 2. Pengaturan (hanya yang diisi)
  const p = await repo.getPengaturan();
  const P = hasil.pengaturan;
  const baru = {
    lokasi: {
      nama: P.namaLokasi ?? p.lokasi.nama,
      latE6: P.lat !== undefined ? toE6(P.lat) : p.lokasi.latE6,
      lngE6: P.lng !== undefined ? toE6(P.lng) : p.lokasi.lngE6,
      radiusM: P.radiusM ?? p.lokasi.radiusM,
      akurasiMaksM: p.lokasi.akurasiMaksM,
    },
    retensiFotoHari: P.retensiHari ?? p.retensiFotoHari,
    kontakData: P.kontakData ?? p.kontakData,
  };
  if (JSON.stringify(baru) !== JSON.stringify(p)) {
    await repo.savePengaturan(baru);
    ringkasan.push(`Pengaturan diperbarui: lokasi ${baru.lokasi.nama}, radius ${baru.lokasi.radiusM} m, foto ${baru.retensiFotoHari} hari, kontak data "${baru.kontakData}".`);
  } else ringkasan.push('Pengaturan: tidak ada perubahan.');
  if (!P.kontakData && p.kontakData === 'HR Hutan Kertas') ringkasan.push('Perhatian: kontak penanggung jawab data masih nilai bawaan. Isi di sheet Pengaturan atau menu Lokasi & privasi.');

  // 3. Karyawan (yang ada di sheet Akun HR langsung dibuat sebagai HR: password, bukan PIN)
  const nikHr = new Set(akunBaruList.map((a) => a.nik));
  let akunBaru = 0;
  let karyawanBaru = 0;
  const { pool } = await import('@/lib/db/pool');
  for (const k of hasil.karyawan) {
    if (nikAda.has(k.nik)) continue;
    const hr = nikHr.has(k.nik);
    const rahasia = hr ? auth.temporaryPassword() : auth.temporaryPin();
    const userId = await auth.createUser({ username: k.email, name: k.nama, title: k.jabatan, role: hr ? 'hr' : 'karyawan' }, rahasia, true);
    try {
      await repo.insertKaryawan(
        { nik: k.nik, nama: k.nama, jabatan: k.jabatan, noHp: k.noHp, tglMasuk: k.tglMasuk, shiftBawaanId: k.shift ? (shiftId.get(k.shift.toLowerCase()) ?? null) : null, hariLibur: k.hariLibur },
        userId,
      );
    } catch (err) {
      await pool().query('DELETE FROM users WHERE id = ?', [userId]);
      throw err;
    }
    kredensial.push({ nama: k.nama, peran: hr ? 'HR' : 'Karyawan', login: k.email, rahasia });
    if (hr) akunBaru++;
    karyawanBaru++;
  }
  ringkasan.push(`Karyawan: ${karyawanBaru} ditambahkan, ${hasil.karyawan.length - karyawanBaru} sudah ada (dilewati, data lama tidak diubah).`);

  // 4. Karyawan lama yang diberi akses HR
  for (const a of akunBaruList) {
    const k = kByNik.get(a.nik);
    if (!k?.userId) continue;
    const pw = auth.temporaryPassword();
    await auth.setLoginPeran(k.userId, k.email, 'hr');
    await auth.setPassword(k.userId, pw, true);
    kredensial.push({ nama: k.nama, peran: 'HR', login: k.email, rahasia: pw });
    akunBaru++;
  }
  if (hasil.akun.length) ringkasan.push(`Akun HR: ${akunBaru} dibuat, ${hasil.akun.length - akunBaru} sudah ada (dilewati).`);

  await repo.audit(user.id, 'impor.data', f.name.slice(0, 100), `shift +${shiftBaru}/~${shiftUbah}, akun +${akunBaru}, karyawan +${karyawanBaru}`);
  revalidatePath('/hr/karyawan');
  revalidatePath('/hr/shift');
  return { ok: true, errors: [], message: 'Impor selesai.', ringkasan, kredensial };
}
