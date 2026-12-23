'use client';

// Panel absen di HP: (1) lokasi GPS dibaca saat halaman ini terbuka saja, (2) selfie live dari
// kamera depan/belakang (tanpa pilihan galeri), (3) kirim. Server memeriksa ulang semuanya.

import { useActionState, useEffect, useRef, useState, startTransition } from 'react';
import { absen } from '@/app/actions/absen';
import { INITIAL_FORM } from '@/lib/form-state';
import { distanceM } from '@/lib/hadir/geo';
import { Icon } from './nav-icons';

export interface LokasiAbsen {
  nama: string;
  latE6: number;
  lngE6: number;
  radiusM: number;
  akurasiMaksM: number;
}

type Posisi = { lat: number; lng: number; akurasi: number; jarakM: number; saat: number };
type Gps = { tahap: 'mencari' } | { tahap: 'ok'; pos: Posisi } | { tahap: 'error'; pesan: string };

const FOTO_W = 480;
const FOTO_H = 640;

function pesanGps(err: GeolocationPositionError): string {
  if (err.code === err.PERMISSION_DENIED) return 'Izin lokasi ditolak. Buka pengaturan browser → izinkan Lokasi untuk situs ini, lalu muat ulang.';
  if (err.code === err.TIMEOUT) return 'GPS belum mendapat posisi. Pastikan Lokasi HP menyala dan coba di tempat terbuka.';
  return 'Lokasi tidak tersedia. Nyalakan GPS/Lokasi di HP lalu muat ulang halaman.';
}

/** `children` = isi kartu shift; panel menambahkan baris lokasi, tombol absen, dan kamera layar penuh. */
export function AbsenPanel({ jenis, lokasi, uji = false, children }: { jenis: 'masuk' | 'pulang'; uji?: boolean; lokasi: LokasiAbsen; children: React.ReactNode }) {
  const [state, action, pending] = useActionState(absen, INITIAL_FORM);
  const [gps, setGps] = useState<Gps>({ tahap: 'mencari' });
  const [aman, setAman] = useState(true);
  const [buka, setBuka] = useState(false);
  const [kamera, setKamera] = useState<'mati' | 'menyala' | 'error'>('mati');
  const [sisi, setSisi] = useState<'user' | 'environment'>('user');
  const [cermin, setCermin] = useState(true);
  const [kameraPesan, setKameraPesan] = useState('');
  const [foto, setFoto] = useState<{ blob: Blob; url: string } | null>(null);
  // Pesan server dari percobaan sebelumnya disembunyikan begitu kamera dibuka lagi.
  const [segar, setSegar] = useState<typeof state | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const mintaRef = useRef(0);

  // GPS hanya aktif selama halaman absen terbuka; berhenti saat ditutup.
  useEffect(() => {
    setAman(window.isSecureContext);
    if (!('geolocation' in navigator)) {
      setGps({ tahap: 'error', pesan: 'Browser ini tidak mendukung lokasi. Pakai Chrome/Safari terbaru.' });
      return;
    }
    const id = navigator.geolocation.watchPosition(
      (p) => {
        const titik = { latE6: Math.round(p.coords.latitude * 1e6), lngE6: Math.round(p.coords.longitude * 1e6) };
        let jarakM = Number.POSITIVE_INFINITY;
        try {
          jarakM = distanceM(lokasi, titik);
        } catch {
          // di luar ±30° lintang: jelas di luar area
        }
        setGps({ tahap: 'ok', pos: { lat: p.coords.latitude, lng: p.coords.longitude, akurasi: p.coords.accuracy, jarakM, saat: p.timestamp } });
      },
      (err) => setGps({ tahap: 'error', pesan: pesanGps(err) }),
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20_000 },
    );
    return () => navigator.geolocation.clearWatch(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- cukup bila titik berubah
  }, [lokasi.latE6, lokasi.lngE6]);

  const matikanKamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setKamera('mati');
  };

  useEffect(
    () => () => {
      mintaRef.current++;
      streamRef.current?.getTracks().forEach((t) => t.stop());
    },
    [],
  );

  // Pasang stream setelah elemen <video> benar-benar ter-render.
  useEffect(() => {
    const v = videoRef.current;
    if (kamera === 'menyala' && v && streamRef.current && v.srcObject !== streamRef.current) {
      v.srcObject = streamRef.current;
      void v.play().catch(() => undefined);
    }
  }, [kamera]);

  useEffect(() => {
    if (state.ok) {
      navigator.vibrate?.(60);
      matikanKamera();
      setFoto(null);
      setBuka(false);
    }
  }, [state]);

  // Layar kamera menutup halaman: halaman di belakangnya tidak ikut tergulir.
  useEffect(() => {
    if (!buka) return;
    const lama = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = lama;
    };
  }, [buka]);

  const bukaKamera = async (pilih: 'user' | 'environment' = sisi) => {
    const ke = ++mintaRef.current;
    matikanKamera();
    setBuka(true);
    setSegar(state);
    setSisi(pilih);
    setKameraPesan('');
    if (foto) {
      URL.revokeObjectURL(foto.url);
      setFoto(null);
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: pilih, width: { ideal: 960 }, height: { ideal: 1280 } }, audio: false });
      if (ke !== mintaRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;
      // HP tanpa kamera belakang tetap memberi kamera depan: cerminkan sesuai kamera yang benar-benar dipakai.
      setCermin((stream.getVideoTracks()[0]?.getSettings().facingMode ?? pilih) !== 'environment');
      setKamera('menyala');
    } catch (err) {
      if (ke !== mintaRef.current) return;
      setKamera('error');
      const name = err instanceof DOMException ? err.name : '';
      setKameraPesan(
        name === 'NotAllowedError'
          ? 'Izin kamera ditolak. Buka pengaturan browser → izinkan Kamera untuk situs ini.'
          : name === 'NotFoundError'
            ? 'Kamera tidak ditemukan di perangkat ini.'
            : 'Kamera tidak bisa dibuka. Tutup aplikasi lain yang memakai kamera, lalu coba lagi.',
      );
    }
  };

  const batal = () => {
    mintaRef.current++;
    matikanKamera();
    if (foto) URL.revokeObjectURL(foto.url);
    setFoto(null);
    setBuka(false);
  };

  const ambilFoto = () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = FOTO_W;
    canvas.height = FOTO_H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    // Potong tengah ke rasio 3:4; kamera depan dicerminkan seperti yang dilihat di layar.
    const target = FOTO_W / FOTO_H;
    let sw = v.videoWidth;
    let sh = v.videoHeight;
    if (sw / sh > target) sw = Math.round(sh * target);
    else sh = Math.round(sw / target);
    const sx = (v.videoWidth - sw) / 2;
    const sy = (v.videoHeight - sh) / 2;
    if (cermin) {
      ctx.translate(FOTO_W, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(v, sx, sy, sw, sh, 0, 0, FOTO_W, FOTO_H);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        setFoto({ blob, url: URL.createObjectURL(blob) });
        matikanKamera();
      },
      'image/jpeg',
      0.72,
    );
  };

  const pos = gps.tahap === 'ok' ? gps.pos : null;
  const diArea = pos ? pos.jarakM <= lokasi.radiusM : false;
  const akurat = pos ? pos.akurasi <= lokasi.akurasiMaksM : false;
  const siap = Boolean((uji || (pos && diArea && akurat)) && foto && !pending);

  const kirim = () => {
    if (!foto || (!pos && !uji)) return;
    const fd = new FormData();
    fd.set('jenis', jenis);
    if (pos) {
      fd.set('lat', String(pos.lat));
      fd.set('lng', String(pos.lng));
      fd.set('akurasi', String(pos.akurasi));
    }
    fd.set('foto', new File([foto.blob], 'selfie.jpg', { type: 'image/jpeg' }));
    startTransition(() => action(fd));
  };

  const judul = jenis === 'masuk' ? 'Absen masuk' : 'Absen pulang';
  const jarak = pos ? (pos.jarakM === Number.POSITIVE_INFINITY ? 'jauh' : `${pos.jarakM.toLocaleString('id-ID')} m`) : '';
  const [kelas, teks, rinci] =
    gps.tahap === 'mencari'
      ? ['wait', 'Mencari lokasi…', '']
      : gps.tahap === 'error'
        ? ['out', 'Lokasi gagal dibaca', gps.pesan]
        : !akurat
          ? ['warn', 'Kurang akurat', `±${Math.round(pos!.akurasi)} m, harus ±${lokasi.akurasiMaksM} m. Pindah ke tempat terbuka dan tunggu sebentar.`]
          : diArea
            ? ['in', 'Di area', `${jarak} dari titik ${lokasi.nama}, akurasi ±${Math.round(pos!.akurasi)} m`]
            : ['out', 'Di luar area', `${jarak} dari titik ${lokasi.nama}, batas ${lokasi.radiusM} m`];
  const barisLokasi = (
    <div className={`lokasi ${kelas}`} aria-live="polite">
      <Icon name="pin" />
      <div>
        <strong>{teks}</strong>
        {rinci ? <div className="small muted">{rinci}</div> : null}
      </div>
    </div>
  );
  // Selagi GPS masih mencari, kamera sudah boleh dibuka supaya tidak menunggu dua kali.
  const bolehBuka = uji || gps.tahap === 'mencari' || (diArea && akurat);
  const galat = !state.ok && state !== segar ? state.errors[0] : undefined;

  return (
    <>
      {!aman ? (
        <div className="alert warn" role="alert">
          Halaman ini dibuka tanpa HTTPS, jadi kamera dan lokasi diblokir browser. Buka alamat aplikasi yang diawali <strong>https://</strong>.
        </div>
      ) : null}

      <div className="card">
        {children}
        {barisLokasi}
      </div>

      {state.ok && state.message && !buka ? (
        <div className="alert good berhasil" role="status">
          <span className="cap">
            <Icon name="cek" />
          </span>
          <span>{state.message}</span>
        </div>
      ) : null}
      {buka ? null : (
        <button type="button" className={`btn block ${jenis === 'masuk' ? 'primary' : 'sun'}`} disabled={!bolehBuka} onClick={() => bukaKamera()}>
          <Icon name="camera" /> {judul}
        </button>
      )}

      {buka ? (
        <div className="cam" role="dialog" aria-modal="true" aria-label={judul}>
          <div className="cam-atas">
            <button type="button" onClick={batal} disabled={pending}>
              Batal
            </button>
            {judul}
            <span />
          </div>
          <div className="cam-layar">
            {foto ? (
              <img src={foto.url} alt="Pratinjau selfie" />
            ) : kamera === 'menyala' ? (
              <>
                <video ref={videoRef} playsInline muted autoPlay style={{ transform: cermin ? undefined : 'none' }} aria-label={sisi === 'user' ? 'Kamera depan' : 'Kamera belakang'} />
                <div className="cam-garis" aria-hidden />
              </>
            ) : (
              <p className="cam-pesan" role={kamera === 'error' ? 'alert' : 'status'}>
                {kamera === 'error' ? kameraPesan : 'Membuka kamera…'}
              </p>
            )}
          </div>
          <div className="cam-alas">
            {barisLokasi}
            {galat ? (
              <div className="alert bad" role="alert">
                {galat}
              </div>
            ) : null}
            {foto ? (
              <div className="stack" style={{ gap: 8 }}>
                <button type="button" className={`btn block ${jenis === 'masuk' ? 'primary' : 'sun'}`} disabled={!siap} onClick={kirim}>
                  {pending ? 'Mengirim…' : judul}
                </button>
                <button type="button" className="btn" style={{ minHeight: 44 }} disabled={pending} onClick={() => bukaKamera()}>
                  Ulangi foto
                </button>
              </div>
            ) : kamera === 'error' ? (
              <button type="button" className="btn primary block" onClick={() => bukaKamera()}>
                Coba lagi
              </button>
            ) : (
              <div className="cam-tombol">
                <span />
                <div>
                  <button type="button" className="rana" style={{ display: 'block', margin: '0 auto' }} onClick={ambilFoto} disabled={kamera !== 'menyala'} aria-labelledby="rana-teks" />
                  <div className="rana-teks" id="rana-teks">
                    Ambil foto
                  </div>
                </div>
                <button type="button" className="tukar" onClick={() => bukaKamera(sisi === 'user' ? 'environment' : 'user')}>
                  <Icon name="tukar" />
                  Kamera {sisi === 'user' ? 'belakang' : 'depan'}
                </button>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </>
  );
}
