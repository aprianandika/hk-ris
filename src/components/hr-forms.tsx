'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { useFormSubmit } from '@/lib/use-form';
import {
  bersihkanFotoSekarang,
  jadikanHr, tambahOwner,
  koreksiAbsen,
  simpanIzin,
  simpanKaryawan,
  simpanPengaturan,
  simpanShift,
  ubahJadwal,
} from '@/app/actions/hr';
import { INITIAL_FORM, type FormState } from '@/lib/form-state';
import { Outcome } from './outcome';

type Action = (prev: FormState, form: FormData) => Promise<FormState>;

/** Tombol aksi kecil dengan field tersembunyi dan konfirmasi opsional. */
export function MiniAction({
  action,
  fields,
  label,
  confirm,
  tone = '',
}: {
  action: Action;
  fields: Record<string, string | number>;
  label: string;
  confirm?: string;
  tone?: '' | 'primary' | 'danger';
}) {
  const { state, onSubmit, pending, ref } = useFormSubmit(action, INITIAL_FORM);
  return (
    <form ref={ref} onSubmit={onSubmit} className="stack" style={{ gap: 8 }}>
      {Object.entries(fields).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={String(v)} />
      ))}
      <button
        type="submit"
        className={`btn small ${tone}`.trim()}
        disabled={pending}
        onClick={(e) => {
          if (confirm && !window.confirm(confirm)) e.preventDefault();
        }}
      >
        {pending ? '…' : label}
      </button>
      <Outcome state={state} />
    </form>
  );
}

// ── Karyawan ────────────────────────────────────────────────────────────────────────────────

export interface ShiftOpsi {
  id: number;
  nama: string;
  mulai: string;
  selesai: string;
  aktif: boolean;
}

export interface KaryawanAwal {
  id?: number;
  nik: string;
  email: string;
  nama: string;
  jabatan: string;
  noHp: string;
  tglMasuk: string;
  shiftBawaanId: number | null;
  hariLibur: number | null;
}

const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

export function KaryawanForm({ awal, shifts, onDone }: { awal: KaryawanAwal; shifts: ShiftOpsi[]; onDone?: () => void }) {
  const { state, onSubmit, pending, ref } = useFormSubmit(async (p: FormState, f: FormData) => {
    const r = await simpanKaryawan(p, f);
    if (r.ok && awal.id) onDone?.();
    return r;
  }, INITIAL_FORM, { resetOnSuccess: !awal.id });
  const baru = !awal.id;
  return (
    <form ref={ref} onSubmit={onSubmit} className="stack" style={{ gap: 12 }}>
      {awal.id ? <input type="hidden" name="id" value={awal.id} /> : null}
      <div className="form-grid">
        <div className="field">
          <label htmlFor={`nik-${awal.id ?? 'baru'}`}>NIK karyawan</label>
          <input id={`nik-${awal.id ?? 'baru'}`} name="nik" className="input mono" defaultValue={awal.nik} required readOnly={!baru} placeholder="HK013" />
        </div>
        <div className="field">
          <label htmlFor={`nama-${awal.id ?? 'baru'}`}>Nama lengkap</label>
          <input id={`nama-${awal.id ?? 'baru'}`} name="nama" className="input" defaultValue={awal.nama} required />
        </div>
        <div className="field">
          <label htmlFor={`em-${awal.id ?? 'baru'}`}>Email login</label>
          <input id={`em-${awal.id ?? 'baru'}`} name="email" className="input" defaultValue={awal.email} required autoCapitalize="none" spellCheck={false} placeholder="nama@hutankertas.id" />
        </div>
        <div className="field">
          <label htmlFor={`jab-${awal.id ?? 'baru'}`}>Jabatan</label>
          <input id={`jab-${awal.id ?? 'baru'}`} name="jabatan" className="input" defaultValue={awal.jabatan} required placeholder="Barista" />
        </div>
        <div className="field">
          <label htmlFor={`hp-${awal.id ?? 'baru'}`}>No. HP (opsional)</label>
          <input id={`hp-${awal.id ?? 'baru'}`} name="noHp" className="input" defaultValue={awal.noHp} inputMode="tel" />
        </div>
        <div className="field">
          <label htmlFor={`tgl-${awal.id ?? 'baru'}`}>Mulai kerja</label>
          <input id={`tgl-${awal.id ?? 'baru'}`} name="tglMasuk" type="date" className="input" defaultValue={awal.tglMasuk} required />
        </div>
        <div className="field">
          <label htmlFor={`sh-${awal.id ?? 'baru'}`}>Rencana shift (opsional)</label>
          <select id={`sh-${awal.id ?? 'baru'}`} name="shift" className="input" defaultValue={awal.shiftBawaanId ?? ''}>
            <option value="">Otomatis (ikut jam absen)</option>
            {shifts
              .filter((s) => s.aktif || s.id === awal.shiftBawaanId)
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nama} {s.mulai}–{s.selesai}
                </option>
              ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor={`lb-${awal.id ?? 'baru'}`}>Libur mingguan</label>
          <select id={`lb-${awal.id ?? 'baru'}`} name="hariLibur" className="input" defaultValue={awal.hariLibur ?? ''}>
            <option value="">Tidak ada</option>
            {HARI.map((h, i) => (
              <option key={h} value={i}>
                {h}
              </option>
            ))}
          </select>
        </div>
      </div>
      <Outcome state={state} />
      <div className="row">
        <button className="btn primary" type="submit" disabled={pending}>
          {pending ? 'Menyimpan…' : baru ? 'Tambah karyawan & buat PIN' : 'Simpan perubahan'}
        </button>
        {baru ? <span className="small muted">PIN sementara muncul sekali setelah disimpan; karyawan wajib menggantinya saat login pertama.</span> : null}
      </div>
    </form>
  );
}

/** Form ubah dibuka di jendela sendiri supaya tidak terjepit di sel tabel. */
export function EditKaryawan({ awal, shifts }: { awal: KaryawanAwal; shifts: ShiftOpsi[] }) {
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (open) dialog.current?.showModal();
  }, [open]);
  return (
    <>
      <button type="button" className="btn small" onClick={() => setOpen(true)}>
        Ubah
      </button>
      {open ? (
        <dialog ref={dialog} className="jendela" aria-label={`Ubah ${awal.nama}`} onClose={() => setOpen(false)}>
          <div className="spread" style={{ marginBottom: 16, flexWrap: 'nowrap' }}>
            <h2 style={{ margin: 0 }}>Ubah {awal.nama}</h2>
            <button type="button" className="btn small" onClick={() => dialog.current?.close()}>
              Tutup
            </button>
          </div>
          <KaryawanForm awal={awal} shifts={shifts} />
        </dialog>
      ) : null}
    </>
  );
}

// ── Shift ───────────────────────────────────────────────────────────────────────────────────

export function ShiftForm({ awal }: { awal?: { id: number; nama: string; mulai: string; selesai: string; toleransiMenit: number; aktif: boolean } }) {
  const { state, onSubmit, pending, ref } = useFormSubmit(simpanShift, INITIAL_FORM);
  const k = awal?.id ?? 'baru';
  return (
    <form ref={ref} onSubmit={onSubmit} className="stack" style={{ gap: 12 }}>
      {awal ? <input type="hidden" name="id" value={awal.id} /> : null}
      <div className="form-grid satu-baris">
        <div className="field">
          <label htmlFor={`sn-${k}`}>Nama</label>
          <input id={`sn-${k}`} name="nama" className="input" defaultValue={awal?.nama} required placeholder="Event malam" />
        </div>
        <div className="field">
          <label htmlFor={`sm-${k}`}>Mulai</label>
          <input id={`sm-${k}`} name="mulai" type="time" className="input" defaultValue={awal?.mulai ?? '09:00'} required />
        </div>
        <div className="field">
          <label htmlFor={`ss-${k}`}>Selesai</label>
          <input id={`ss-${k}`} name="selesai" type="time" className="input" defaultValue={awal?.selesai ?? '17:00'} required />
        </div>
        <div className="field">
          <label htmlFor={`st-${k}`}>Toleransi telat (menit)</label>
          <input id={`st-${k}`} name="toleransi" type="number" min={0} max={120} className="input" defaultValue={awal?.toleransiMenit ?? 10} required />
        </div>
        <div className="field">
          <label htmlFor={`sa-${k}`}>Status</label>
          <select id={`sa-${k}`} name="aktif" className="input" defaultValue={awal?.aktif === false ? '0' : '1'}>
            <option value="1">Aktif</option>
            <option value="0">Nonaktif</option>
          </select>
        </div>
        <div>
          <button className={`btn${awal ? '' : ' primary'}`} type="submit" disabled={pending}>
            {pending ? 'Menyimpan…' : awal ? 'Simpan' : 'Tambah shift'}
          </button>
        </div>
      </div>
      <Outcome state={state} />
    </form>
  );
}

// ── Jadwal ──────────────────────────────────────────────────────────────────────────────────

export function JadwalCell({
  empId,
  tanggal,
  nilai,
  bawaanLabel,
  shifts,
  label,
}: {
  empId: number;
  tanggal: string;
  /** 'bawaan' | 'libur' | id shift */
  nilai: string;
  bawaanLabel: string;
  shifts: ShiftOpsi[];
  label: string;
}) {
  const [v, setV] = useState(nilai);
  const [pending, start] = useTransition();
  const [err, setErr] = useState('');
  const isLibur = v === 'libur' || (v === 'bawaan' && bawaanLabel === 'Libur');
  return (
    <>
      <select
        aria-label={label}
        className={`${v !== 'bawaan' ? 'ex' : ''}${isLibur ? ' off' : ''}`}
        value={v}
        disabled={pending}
        title={err || (v === 'bawaan' ? 'Mengikuti rencana shift & libur mingguan' : 'Pengecualian untuk tanggal ini')}
        onChange={(e) => {
          const next = e.target.value;
          const prev = v;
          setV(next);
          setErr('');
          start(async () => {
            const r = await ubahJadwal(empId, tanggal, next);
            if (!r.ok) {
              setV(prev);
              setErr(r.errors[0] ?? 'Gagal');
            }
          });
        }}
      >
        <option value="bawaan">{bawaanLabel}</option>
        <optgroup label="Ganti untuk tanggal ini">
        {shifts
          .filter((s) => s.aktif)
          .map((s) => (
            <option key={s.id} value={String(s.id)}>
              {s.nama} {s.mulai}
            </option>
          ))}
        <option value="libur">Libur</option>
        </optgroup>
      </select>
      {err ? (
        <div className="small" style={{ color: 'var(--bad)' }}>
          {err}
        </div>
      ) : null}
    </>
  );
}

// ── Koreksi absensi ─────────────────────────────────────────────────────────────────────────

export function KoreksiForm({
  karyawan,
  awal,
}: {
  karyawan: Array<{ id: number; nama: string }>;
  awal: { empId?: number; tanggal: string; masuk?: string; pulang?: string; maxTanggal: string };
}) {
  const { state, onSubmit, pending, ref } = useFormSubmit(koreksiAbsen, INITIAL_FORM);
  return (
    <form ref={ref} onSubmit={onSubmit} className="stack" style={{ gap: 12 }}>
      <div className="form-grid">
        <div className="field">
          <label htmlFor="k-emp">Karyawan</label>
          <select id="k-emp" name="empId" className="input" defaultValue={awal.empId ?? ''} required>
            <option value="" disabled>
              Pilih…
            </option>
            {karyawan.map((k) => (
              <option key={k.id} value={k.id}>
                {k.nama}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="k-tgl">Tanggal</label>
          <input id="k-tgl" name="tanggal" type="date" className="input" defaultValue={awal.tanggal} max={awal.maxTanggal} required />
        </div>
        <div className="field">
          <label htmlFor="k-in">Jam masuk</label>
          <input id="k-in" name="masuk" type="time" className="input" defaultValue={awal.masuk} />
        </div>
        <div className="field">
          <label htmlFor="k-out">Jam pulang</label>
          <input id="k-out" name="pulang" type="time" className="input" defaultValue={awal.pulang} />
        </div>
      </div>
      <div className="field">
        <label htmlFor="k-alasan">Alasan koreksi (wajib, tercatat di log audit)</label>
        <input id="k-alasan" name="alasan" className="input" required minLength={5} maxLength={255} placeholder="Mis. HP mati, sudah dikonfirmasi supervisor" />
      </div>
      <Outcome state={state} />
      <div>
        <button className="btn primary" type="submit" disabled={pending}>
          {pending ? 'Menyimpan…' : 'Simpan koreksi'}
        </button>
      </div>
    </form>
  );
}

// ── Izin ────────────────────────────────────────────────────────────────────────────────────

export function IzinForm({ karyawan, hariIni }: { karyawan: Array<{ id: number; nama: string }>; hariIni: string }) {
  const { state, onSubmit, pending, ref } = useFormSubmit(simpanIzin, INITIAL_FORM, { resetOnSuccess: true });
  return (
    <form ref={ref} onSubmit={onSubmit} className="stack" style={{ gap: 12 }}>
      <div className="form-grid">
        <div className="field">
          <label htmlFor="i-emp">Karyawan</label>
          <select id="i-emp" name="empId" className="input" defaultValue="" required>
            <option value="" disabled>
              Pilih…
            </option>
            {karyawan.map((k) => (
              <option key={k.id} value={k.id}>
                {k.nama}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="i-jenis">Jenis</label>
          <select id="i-jenis" name="jenis" className="input" defaultValue="sakit">
            <option value="sakit">Sakit</option>
            <option value="izin">Izin</option>
            <option value="cuti">Cuti</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="i-dari">Dari</label>
          <input id="i-dari" name="dari" type="date" className="input" defaultValue={hariIni} required />
        </div>
        <div className="field">
          <label htmlFor="i-sampai">Sampai</label>
          <input id="i-sampai" name="sampai" type="date" className="input" defaultValue={hariIni} />
        </div>
      </div>
      <div className="field">
        <label htmlFor="i-cat">Catatan (opsional)</label>
        <input id="i-cat" name="catatan" className="input" maxLength={255} placeholder="Mis. surat dokter diterima" />
      </div>
      <Outcome state={state} />
      <div>
        <button className="btn primary" type="submit" disabled={pending}>
          {pending ? 'Menyimpan…' : 'Catat'}
        </button>
      </div>
    </form>
  );
}

// ── Pengaturan ──────────────────────────────────────────────────────────────────────────────

export function PengaturanForm({ awal }: { awal: { nama: string; lat: string; lng: string; radius: number; akurasi: number; retensi: number; kontak: string } }) {
  const { state, onSubmit, pending, ref } = useFormSubmit(simpanPengaturan, INITIAL_FORM);
  return (
    <form ref={ref} onSubmit={onSubmit} className="stack" style={{ gap: 12 }}>
      <div className="form-grid">
        <div className="field">
          <label htmlFor="p-nama">Nama lokasi</label>
          <input id="p-nama" name="nama" className="input" defaultValue={awal.nama} required />
        </div>
        <div className="field">
          <label htmlFor="p-lat">Lintang (latitude)</label>
          <input id="p-lat" name="lat" className="input mono" defaultValue={awal.lat} required inputMode="decimal" />
        </div>
        <div className="field">
          <label htmlFor="p-lng">Bujur (longitude)</label>
          <input id="p-lng" name="lng" className="input mono" defaultValue={awal.lng} required inputMode="decimal" />
        </div>
        <div className="field">
          <label htmlFor="p-rad">Radius absen (m)</label>
          <input id="p-rad" name="radius" type="number" min={50} max={1000} className="input" defaultValue={awal.radius} required />
        </div>
        <div className="field">
          <label htmlFor="p-acc">Batas akurasi GPS (m)</label>
          <input id="p-acc" name="akurasi" type="number" min={10} max={500} className="input" defaultValue={awal.akurasi} required />
        </div>
        <div className="field">
          <label htmlFor="p-ret">Masa simpan foto (hari)</label>
          <input id="p-ret" name="retensi" type="number" min={7} max={365} className="input" defaultValue={awal.retensi} required />
        </div>
      </div>
      <div className="field">
        <label htmlFor="p-kontak">Penanggung jawab data pribadi (tampil di pemberitahuan privasi)</label>
        <input id="p-kontak" name="kontak" className="input" defaultValue={awal.kontak} required maxLength={200} placeholder="Nama HR · nomor WhatsApp/email kantor" />
      </div>
      <Outcome state={state} />
      <div>
        <button className="btn primary" type="submit" disabled={pending}>
          {pending ? 'Menyimpan…' : 'Simpan pengaturan'}
        </button>
      </div>
    </form>
  );
}

export function PurgeButton() {
  const { state, onSubmit, pending, ref } = useFormSubmit(bersihkanFotoSekarang, INITIAL_FORM);
  return (
    <form ref={ref} onSubmit={onSubmit} className="stack" style={{ gap: 8 }}>
      <div>
        <button className="btn" type="submit" disabled={pending}>
          {pending ? 'Membersihkan…' : 'Hapus foto lewat masa simpan sekarang'}
        </button>
      </div>
      <Outcome state={state} />
    </form>
  );
}

// ── Akun HR ─────────────────────────────────────────────────────────────────────────────────

export function JadikanHrForm({ karyawan }: { karyawan: Array<{ id: number; email: string; nama: string; jabatan: string }> }) {
  const { state, onSubmit, pending, ref } = useFormSubmit(jadikanHr, INITIAL_FORM, { resetOnSuccess: true });
  return (
    <form ref={ref} onSubmit={onSubmit} className="stack" style={{ gap: 12 }}>
      <div className="form-grid">
        <div className="field">
          <label htmlFor="u-kar">Karyawan</label>
          <select id="u-kar" name="karyawanId" className="input" required defaultValue="">
            <option value="" disabled>
              Pilih karyawan
            </option>
            {karyawan.map((k) => (
              <option key={k.id} value={k.id}>
                {k.nama} · {k.jabatan} ({k.email})
              </option>
            ))}
          </select>
        </div>
        <div>
          <button className="btn primary" type="submit" disabled={pending}>
            {pending ? 'Menyimpan…' : 'Jadikan HR'}
          </button>
        </div>
      </div>
      <Outcome state={state} />
    </form>
  );
}

export function TambahOwnerForm() {
  const { state, onSubmit, pending, ref } = useFormSubmit(tambahOwner, INITIAL_FORM, { resetOnSuccess: true });
  return (
    <form ref={ref} onSubmit={onSubmit} className="stack" style={{ gap: 12 }}>
      <div className="form-grid">
        <div className="field">
          <label htmlFor="o-nama">Nama</label>
          <input id="o-nama" name="nama" className="input" required minLength={2} maxLength={120} autoComplete="off" />
        </div>
        <div className="field">
          <label htmlFor="o-email">Email login (@hutankertas.id)</label>
          <input id="o-email" name="email" className="input" required autoComplete="off" autoCapitalize="none" spellCheck={false} />
        </div>
        <div>
          <button className="btn primary" type="submit" disabled={pending}>
            {pending ? 'Menyimpan…' : 'Buat akun owner'}
          </button>
        </div>
      </div>
      <Outcome state={state} />
    </form>
  );
}
