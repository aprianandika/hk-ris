'use server';

import { revalidatePath } from 'next/cache';
import { RADIUS_MAX_M, RADIUS_MIN_M, deteksiShift, rencanaShift, shiftEfektif, shiftLanjutan, statusMasuk, statusPulang, toE6 } from '@/lib/hadir/aturan';
import type { SnapshotShift } from '@/lib/db/repo';
import { bersihkanFoto } from '@/lib/hadir/data';
import { JENIS_IZIN, type JenisIzin } from '@/lib/hadir/rekap';
import { addDays, hhmmToMinutes, isHHMM, isIsoDate, now, wibDate, wibTime, wibToUtc } from '@/lib/hadir/waktu';
import { actor, done, fail, int, isState, optDate, str, type FormState } from '@/lib/forms';
import { can } from '@/lib/session';
import { emailLogin, emailLoginProblem } from '@/lib/types';

const NIK_RE = /^[A-Za-z0-9._-]{3,32}$/;

// ── Karyawan ────────────────────────────────────────────────────────────────────────────────

function bacaKaryawan(form: FormData): { input: import('@/lib/db/repo').KaryawanInput; errors: string[] } {
  const errors: string[] = [];
  const nik = str(form, 'nik').toUpperCase();
  const nama = str(form, 'nama');
  const jabatan = str(form, 'jabatan');
  const noHp = str(form, 'noHp') || null;
  const tglMasuk = optDate(form, 'tglMasuk');
  const shiftRaw = str(form, 'shift');
  const liburRaw = str(form, 'hariLibur');
  if (!NIK_RE.test(nik)) errors.push('NIK 3–32 karakter: huruf, angka, titik, minus, garis bawah');
  if (nama.length < 2 || nama.length > 120) errors.push('Nama wajib diisi');
  if (jabatan.length < 2 || jabatan.length > 80) errors.push('Jabatan wajib diisi');
  if (noHp && !/^[0-9+ -]{8,20}$/.test(noHp)) errors.push('Nomor HP tidak valid');
  if (!tglMasuk) errors.push('Tanggal masuk kerja wajib diisi');
  const hariLibur = liburRaw === '' ? null : Number(liburRaw);
  if (hariLibur !== null && !(Number.isInteger(hariLibur) && hariLibur >= 0 && hariLibur <= 6)) errors.push('Hari libur tidak valid');
  const shiftBawaanId = shiftRaw === '' ? null : Number(shiftRaw);
  if (shiftBawaanId !== null && !Number.isInteger(shiftBawaanId)) errors.push('Shift tidak valid');
  return { input: { nik, nama, jabatan, noHp, tglMasuk: tglMasuk ?? '', shiftBawaanId, hariLibur }, errors };
}

export async function simpanKaryawan(_prev: FormState, form: FormData): Promise<FormState> {
  const user = await actor('hr.ubah');
  if (isState(user)) return user;
  const repo = await import('@/lib/db/repo');
  const auth = await import('@/lib/db/auth');
  const id = int(form, 'id');
  const { input, errors } = bacaKaryawan(form);
  const email = emailLogin(str(form, 'email'));
  const emailSalah = emailLoginProblem(email);
  if (emailSalah) errors.push(emailSalah);
  if (errors.length) return fail(...errors);
  const pemakai = await auth.userByUsername(email);

  if (Number.isFinite(id)) {
    const lama = await repo.getKaryawan(id);
    if (!lama) return fail('Karyawan tidak ditemukan');
    if (pemakai && pemakai.id !== lama.userId) return fail(`Email ${email} sudah dipakai`);
    if (lama.userId && email !== lama.email) {
      if (lama.hr && !can(user, 'pengguna.kelola')) return fail('Email akun HR hanya bisa diubah Superadmin');
      await auth.setLoginPeran(lama.userId, email, lama.hr ? 'hr' : 'karyawan');
    }
    // NIK = kunci data karyawan; tidak diubah setelah dibuat.
    await repo.updateKaryawan(id, { ...input, nik: lama.nik });
    if (lama.userId) await auth.updateUser(lama.userId, { name: input.nama, title: input.jabatan, role: lama.hr ? 'hr' : 'karyawan' });
    await repo.audit(user.id, 'karyawan.ubah', `${lama.nik} ${input.nama}`);
    revalidatePath('/hr/karyawan');
    return done('Data karyawan disimpan.');
  }

  if (await repo.nikDipakai(input.nik)) return fail(`NIK ${input.nik} sudah dipakai`);
  if (pemakai) return fail(`Email ${email} sudah dipakai`);
  const pin = auth.temporaryPin();
  const userId = await auth.createUser({ username: email, name: input.nama, title: input.jabatan, role: 'karyawan' }, pin, true);
  try {
    const empId = await repo.insertKaryawan(input, userId);
    await repo.audit(user.id, 'karyawan.tambah', `${input.nik} ${input.nama}`);
    revalidatePath('/hr/karyawan');
    return {
      ok: true,
      errors: [],
      message: `Karyawan ${input.nama} ditambahkan (id ${empId}).`,
      temporary: { username: email, password: pin },
    };
  } catch (err) {
    const { pool } = await import('@/lib/db/pool');
    await pool().query('DELETE FROM users WHERE id = ?', [userId]);
    throw err;
  }
}

export async function setAktifKaryawan(_prev: FormState, form: FormData): Promise<FormState> {
  const user = await actor('hr.ubah');
  if (isState(user)) return user;
  const repo = await import('@/lib/db/repo');
  const auth = await import('@/lib/db/auth');
  const k = await repo.getKaryawan(int(form, 'id'));
  if (!k) return fail('Karyawan tidak ditemukan');
  if (k.hr && !can(user, 'pengguna.kelola')) return fail('Akun HR hanya bisa diaktifkan/dinonaktifkan Superadmin');
  const aktif = str(form, 'aktif') === '1';
  await repo.setKaryawanAktif(k.id, aktif);
  if (k.userId) await auth.setActive(k.userId, aktif);
  if (!aktif) await repo.hapusFotoProfil(k.id);
  await repo.audit(user.id, aktif ? 'karyawan.aktifkan' : 'karyawan.nonaktifkan', `${k.nik} ${k.nama}`);
  revalidatePath('/hr/karyawan');
  return done(aktif ? 'Karyawan diaktifkan kembali.' : 'Karyawan dinonaktifkan; akun loginnya dikunci.');
}

export async function resetPin(_prev: FormState, form: FormData): Promise<FormState> {
  const user = await actor('hr.ubah');
  if (isState(user)) return user;
  const repo = await import('@/lib/db/repo');
  const auth = await import('@/lib/db/auth');
  const k = await repo.getKaryawan(int(form, 'id'));
  if (!k?.userId) return fail('Karyawan tidak punya akun login');
  if (k.hr) return fail('Akun HR memakai password; reset oleh Superadmin di menu Akun HR');
  const pin = auth.temporaryPin();
  await auth.setPassword(k.userId, pin, true);
  await repo.audit(user.id, 'karyawan.reset_pin', `${k.nik} ${k.nama}`);
  revalidatePath('/hr/karyawan');
  return { ok: true, errors: [], message: `PIN ${k.nama} direset.`, temporary: { username: k.email, password: pin } };
}

// ── Shift ───────────────────────────────────────────────────────────────────────────────────

export async function simpanShift(_prev: FormState, form: FormData): Promise<FormState> {
  const user = await actor('hr.ubah');
  if (isState(user)) return user;
  const repo = await import('@/lib/db/repo');
  const id = int(form, 'id');
  const nama = str(form, 'nama');
  const mulai = str(form, 'mulai');
  const selesai = str(form, 'selesai');
  const toleransi = int(form, 'toleransi');
  const aktif = str(form, 'aktif') !== '0';
  const errors: string[] = [];
  if (nama.length < 2 || nama.length > 40) errors.push('Nama shift 2–40 karakter');
  if (!isHHMM(mulai) || !isHHMM(selesai)) errors.push('Jam mulai/selesai format JJ:MM');
  else if (mulai === selesai) errors.push('Jam mulai dan selesai tidak boleh sama');
  if (!Number.isInteger(toleransi) || toleransi < 0 || toleransi > 120) errors.push('Toleransi telat 0–120 menit');
  if (errors.length) return fail(...errors);
  const shifts = await repo.listShifts();
  if (shifts.some((s) => s.nama.toLowerCase() === nama.toLowerCase() && s.id !== id)) return fail(`Shift "${nama}" sudah ada`);
  await repo.saveShift({ nama, mulai, selesai, toleransiMenit: toleransi, aktif }, Number.isFinite(id) ? id : undefined);
  await repo.audit(user.id, Number.isFinite(id) ? 'shift.ubah' : 'shift.tambah', `${nama} ${mulai}–${selesai}`);
  revalidatePath('/hr/shift');
  return done(`Shift ${nama} disimpan.`);
}

// ── Jadwal ──────────────────────────────────────────────────────────────────────────────────

/** Ubah jadwal satu sel: 'bawaan' | 'libur' | id shift. Dipanggil langsung dari grid jadwal. */
export async function ubahJadwal(empId: number, tanggal: string, nilai: string): Promise<FormState> {
  const user = await actor('hr.ubah');
  if (isState(user)) return user;
  const repo = await import('@/lib/db/repo');
  if (!isIsoDate(tanggal) || !Number.isInteger(empId)) return fail('Data jadwal tidak valid');
  const k = await repo.getKaryawan(empId);
  if (!k) return fail('Karyawan tidak ditemukan');
  let v: number | null | 'bawaan';
  if (nilai === 'bawaan') v = 'bawaan';
  else if (nilai === 'libur') v = null;
  else {
    const id = Number(nilai);
    if (!(await repo.listShifts()).some((s) => s.id === id && s.aktif)) return fail('Shift tidak ditemukan/aktif');
    v = id;
  }
  await repo.setPengecualian(empId, tanggal, v);
  await repo.audit(user.id, 'jadwal.ubah', `${k.nik} ${tanggal}`, String(nilai));
  revalidatePath('/hr/jadwal');
  return done('Jadwal disimpan');
}

// ── Koreksi absensi ─────────────────────────────────────────────────────────────────────────

export async function koreksiAbsen(_prev: FormState, form: FormData): Promise<FormState> {
  const user = await actor('hr.ubah');
  if (isState(user)) return user;
  const repo = await import('@/lib/db/repo');
  const empId = int(form, 'empId');
  const tanggal = str(form, 'tanggal');
  const masukRaw = str(form, 'masuk');
  const pulangRaw = str(form, 'pulang');
  const alasan = str(form, 'alasan');
  const errors: string[] = [];
  if (!isIsoDate(tanggal)) errors.push('Tanggal tidak valid');
  else if (tanggal > wibDate(now())) errors.push('Tidak bisa mengoreksi tanggal yang belum terjadi');
  if (masukRaw && !isHHMM(masukRaw)) errors.push('Jam masuk format JJ:MM');
  if (pulangRaw && !isHHMM(pulangRaw)) errors.push('Jam pulang format JJ:MM');
  if (!masukRaw && pulangRaw) errors.push('Isi jam masuk bila jam pulang diisi');
  if (alasan.length < 5) errors.push('Alasan koreksi wajib diisi (min. 5 karakter)');
  if (errors.length) return fail(...errors);
  const k = await repo.getKaryawan(empId);
  if (!k) return fail('Karyawan tidak ditemukan');

  const lama = await repo.absenHari(empId, tanggal);
  const masuk = masukRaw ? wibToUtc(tanggal, masukRaw) : null;
  const shifts = await repo.listShifts();
  // Shift yang dipakai menilai: snapshot catatan lama bila jam masuk tetap; selain itu dibaca lagi dari jam masuk.
  let shift: SnapshotShift | null;
  if (lama?.shiftMulai && lama.shiftSelesai && (!masuk || (lama.masuk && wibTime(lama.masuk) === masukRaw))) {
    shift = { id: lama.shiftId, nama: lama.shiftNama ?? '', mulai: lama.shiftMulai, selesai: lama.shiftSelesai, toleransiMenit: lama.shiftToleransi ?? 0 };
  } else {
    const ex = await repo.pengecualianAntara(tanggal, tanggal);
    const jadwal = shiftEfektif(k, tanggal, ex.get(empId), new Map(shifts.map((s) => [s.id, s])));
    const d = jadwal && masuk ? deteksiShift(tanggal, shifts, masuk, rencanaShift(jadwal)) : null;
    if (d && !d.ok && d.alasan === 'lewat') return fail('Jam masuk tidak cocok dengan shift mana pun');
    shift = d ? ('shift' in d ? d.shift : null) : rencanaShift(jadwal);
  }
  let pulang = pulangRaw ? wibToUtc(tanggal, pulangRaw) : null;
  if (masuk && pulang && hhmmToMinutes(pulangRaw) <= hhmmToMinutes(masukRaw)) pulang = wibToUtc(addDays(tanggal, 1), pulangRaw);
  const sm = masuk ? statusMasuk(tanggal, shift, masuk) : null;
  const sp = pulang ? statusPulang(tanggal, shift, pulang, shift && shiftLanjutan(tanggal, shift, shifts)) : null;
  await repo.simpanKoreksi({
    empId,
    tanggal,
    shift: shift ? { id: shift.id, nama: shift.nama, mulai: shift.mulai, selesai: shift.selesai, toleransiMenit: shift.toleransiMenit } : null,
    masuk,
    pulang,
    statusMasuk: sm?.status ?? null,
    telatMenit: sm?.telatMenit ?? 0,
    statusPulang: sp?.status ?? null,
    cepatMenit: sp?.cepatMenit ?? 0,
    oleh: user.id,
    alasan,
  });
  await repo.audit(user.id, 'absen.koreksi', `${k.nik} ${tanggal}`, `${masukRaw || '-'}–${pulangRaw || '-'}: ${alasan}`);
  revalidatePath('/hr/absensi');
  return done(`Absensi ${k.nama} tanggal ${tanggal} dikoreksi.`);
}

// ── Izin / sakit / cuti ─────────────────────────────────────────────────────────────────────

export async function simpanIzin(_prev: FormState, form: FormData): Promise<FormState> {
  const user = await actor('hr.ubah');
  if (isState(user)) return user;
  const repo = await import('@/lib/db/repo');
  const empId = int(form, 'empId');
  const dari = optDate(form, 'dari');
  const sampai = optDate(form, 'sampai') ?? dari;
  const jenis = str(form, 'jenis') as JenisIzin;
  const catatan = str(form, 'catatan').slice(0, 255) || null;
  const errors: string[] = [];
  if (!dari) errors.push('Tanggal mulai wajib diisi');
  if (sampai === undefined || (dari && sampai && sampai < dari)) errors.push('Tanggal selesai tidak valid');
  if (!JENIS_IZIN.includes(jenis)) errors.push('Jenis tidak valid');
  if (errors.length || !dari || !sampai) return fail(...errors);
  const tanggal: string[] = [];
  for (let t = dari; t <= sampai; t = addDays(t, 1)) tanggal.push(t);
  if (tanggal.length > 31) return fail('Maksimal 31 hari sekali input');
  const k = await repo.getKaryawan(empId);
  if (!k) return fail('Karyawan tidak ditemukan');
  for (const t of tanggal) await repo.simpanIzin(empId, t, jenis, catatan, user.id);
  await repo.audit(user.id, 'izin.simpan', `${k.nik} ${dari}${sampai !== dari ? `…${sampai}` : ''}`, jenis);
  revalidatePath('/hr/izin');
  return done(`${jenis[0]!.toUpperCase()}${jenis.slice(1)} ${k.nama} dicatat untuk ${tanggal.length} hari.`);
}

export async function hapusIzin(_prev: FormState, form: FormData): Promise<FormState> {
  const user = await actor('hr.ubah');
  if (isState(user)) return user;
  const repo = await import('@/lib/db/repo');
  const id = int(form, 'id');
  await repo.hapusIzin(id);
  await repo.audit(user.id, 'izin.hapus', `#${id}`);
  revalidatePath('/hr/izin');
  return done('Catatan izin dihapus.');
}

// ── Pengaturan ──────────────────────────────────────────────────────────────────────────────

export async function simpanPengaturan(_prev: FormState, form: FormData): Promise<FormState> {
  const user = await actor('hr.ubah');
  if (isState(user)) return user;
  const repo = await import('@/lib/db/repo');
  const nama = str(form, 'nama');
  const lat = Number(str(form, 'lat').replace(',', '.'));
  const lng = Number(str(form, 'lng').replace(',', '.'));
  const radius = int(form, 'radius');
  const akurasi = int(form, 'akurasi');
  const retensi = int(form, 'retensi');
  const kontak = str(form, 'kontak');
  const errors: string[] = [];
  if (nama.length < 2) errors.push('Nama lokasi wajib diisi');
  if (!Number.isFinite(lat) || lat < -11 || lat > 6 || !Number.isFinite(lng) || lng < 95 || lng > 141) errors.push('Koordinat harus di wilayah Indonesia (lintang −11…6, bujur 95…141)');
  if (!Number.isInteger(radius) || radius < RADIUS_MIN_M || radius > RADIUS_MAX_M) errors.push(`Radius ${RADIUS_MIN_M}–${RADIUS_MAX_M} m`);
  if (!Number.isInteger(akurasi) || akurasi < 10 || akurasi > 500) errors.push('Batas akurasi 10–500 m');
  if (!Number.isInteger(retensi) || retensi < 7 || retensi > 365) errors.push('Masa simpan foto 7–365 hari');
  if (kontak.length < 3 || kontak.length > 200) errors.push('Kontak penanggung jawab data wajib diisi');
  if (errors.length) return fail(...errors);
  await repo.savePengaturan({ lokasi: { nama, latE6: toE6(lat), lngE6: toE6(lng), radiusM: radius, akurasiMaksM: akurasi }, retensiFotoHari: retensi, kontakData: kontak });
  await repo.audit(user.id, 'pengaturan.ubah', nama, `${lat},${lng} r=${radius} acc=${akurasi} retensi=${retensi}`);
  revalidatePath('/hr/pengaturan');
  return done('Pengaturan disimpan.');
}

/** Mode uji: absen diterima tanpa cek lokasi selama beberapa jam. Hanya Superadmin. */
export async function ubahUjiLokasi(_prev: FormState, form: FormData): Promise<FormState> {
  const user = await actor('pengguna.kelola');
  if (isState(user)) return user;
  const repo = await import('@/lib/db/repo');
  const nyala = str(form, 'nyala') === '1';
  await repo.setUjiLokasi(nyala ? new Date(now().getTime() + repo.UJI_LOKASI_JAM * 3_600_000) : null);
  await repo.audit(user.id, nyala ? 'uji_lokasi.nyala' : 'uji_lokasi.mati', nyala ? `${repo.UJI_LOKASI_JAM} jam` : '-');
  revalidatePath('/hr/pengaturan');
  revalidatePath('/absen');
  return done(nyala ? 'Mode uji menyala.' : 'Mode uji dimatikan; lokasi dicek lagi.');
}

export async function bersihkanFotoSekarang(_prev: FormState): Promise<FormState> {
  const user = await actor('hr.ubah');
  if (isState(user)) return user;
  const n = (await bersihkanFoto(true)) ?? 0;
  const { audit } = await import('@/lib/db/repo');
  await audit(user.id, 'foto.bersihkan_manual', `${n} foto`);
  revalidatePath('/hr/pengaturan');
  return done(n > 0 ? `${n} foto lama dihapus.` : 'Tidak ada foto yang melewati masa simpan.');
}

// ── Akun HR (hanya Superadmin) ───────────────────────────────────────────────────────────────

/** HR = karyawan yang aksesnya dinaikkan: satu akun untuk absen dan panel HR (email sama; PIN diganti password). */
export async function jadikanHr(_prev: FormState, form: FormData): Promise<FormState> {
  const user = await actor('pengguna.kelola');
  if (isState(user)) return user;
  const auth = await import('@/lib/db/auth');
  const repo = await import('@/lib/db/repo');
  const k = await repo.getKaryawan(int(form, 'karyawanId'));
  if (!k?.userId || !k.aktif) return fail('Pilih karyawan aktif yang akan dijadikan HR');
  if (k.hr) return fail(`${k.nama} sudah berperan HR`);
  const pw = auth.temporaryPassword();
  await auth.setLoginPeran(k.userId, k.email, 'hr');
  await auth.setPassword(k.userId, pw, true);
  await repo.audit(user.id, 'pengguna.jadikan_hr', `${k.nik} ${k.nama}`, k.email);
  revalidatePath('/hr/pengguna');
  revalidatePath('/hr/karyawan');
  return { ok: true, errors: [], message: `${k.nama} sekarang HR. Emailnya tetap; PIN lama diganti password.`, temporary: { username: k.email, password: pw } };
}

/** Cabut akses HR: email tetap, password diganti PIN baru; data absensi tidak berubah. */
export async function cabutHr(_prev: FormState, form: FormData): Promise<FormState> {
  const user = await actor('pengguna.kelola');
  if (isState(user)) return user;
  const auth = await import('@/lib/db/auth');
  const repo = await import('@/lib/db/repo');
  const k = await repo.getKaryawan(int(form, 'karyawanId'));
  if (!k?.userId || !k.hr) return fail('Akun HR tidak ditemukan');
  const pin = auth.temporaryPin();
  await auth.setLoginPeran(k.userId, k.email, 'karyawan');
  await auth.setPassword(k.userId, pin, true);
  await repo.audit(user.id, 'pengguna.cabut_hr', `${k.nik} ${k.nama}`);
  revalidatePath('/hr/pengguna');
  revalidatePath('/hr/karyawan');
  return { ok: true, errors: [], message: `Akses HR ${k.nama} dicabut; kembali absen dengan email + PIN.`, temporary: { username: k.email, password: pin } };
}

/** Akun aplikasi owner: berdiri sendiri, tidak terhubung ke data karyawan. */
export async function tambahOwner(_prev: FormState, form: FormData): Promise<FormState> {
  const user = await actor('pengguna.kelola');
  if (isState(user)) return user;
  const auth = await import('@/lib/db/auth');
  const repo = await import('@/lib/db/repo');
  const nama = str(form, 'nama');
  const email = emailLogin(str(form, 'email'));
  if (nama.length < 2 || nama.length > 120) return fail('Nama wajib diisi');
  const masalah = emailLoginProblem(email);
  if (masalah) return fail(masalah);
  if (await auth.userByUsername(email)) return fail(`Email ${email} sudah dipakai`);
  const pw = auth.temporaryPassword();
  await auth.createUser({ username: email, name: nama, title: 'Owner', role: 'owner' }, pw, true);
  await repo.audit(user.id, 'pengguna.tambah_owner', nama, email);
  revalidatePath('/hr/pengguna');
  return { ok: true, errors: [], message: `Akun owner ${nama} dibuat.`, temporary: { username: email, password: pw } };
}

export async function resetPassword(_prev: FormState, form: FormData): Promise<FormState> {
  const user = await actor('pengguna.kelola');
  if (isState(user)) return user;
  const auth = await import('@/lib/db/auth');
  const repo = await import('@/lib/db/repo');
  const target = await auth.userById(int(form, 'id'));
  if (!target || target.role === 'karyawan') return fail('Pengguna tidak ditemukan');
  if (target.role === 'admin') return fail('Akun Superadmin diganti lewat menu Ganti password oleh pemiliknya sendiri');
  const pw = auth.temporaryPassword();
  await auth.setPassword(target.id, pw, true);
  await repo.audit(user.id, 'pengguna.reset_password', target.username);
  revalidatePath('/hr/pengguna');
  return { ok: true, errors: [], message: `Password ${target.name} direset.`, temporary: { username: target.username, password: pw } };
}

export async function setAktifPengguna(_prev: FormState, form: FormData): Promise<FormState> {
  const user = await actor('pengguna.kelola');
  if (isState(user)) return user;
  const auth = await import('@/lib/db/auth');
  const repo = await import('@/lib/db/repo');
  const target = await auth.userById(int(form, 'id'));
  if (!target || target.role === 'karyawan') return fail('Pengguna tidak ditemukan');
  if (target.id === user.id || target.role === 'admin') return fail('Akun Superadmin tidak bisa dinonaktifkan dari sini');
  const aktif = str(form, 'aktif') === '1';
  await auth.setActive(target.id, aktif);
  const k = await repo.karyawanByUser(target.id);
  if (k) await repo.setKaryawanAktif(k.id, aktif);
  await repo.audit(user.id, aktif ? 'pengguna.aktifkan' : 'pengguna.nonaktifkan', target.username);
  revalidatePath('/hr/pengguna');
  return done(aktif ? 'Akun diaktifkan.' : 'Akun dinonaktifkan.');
}

