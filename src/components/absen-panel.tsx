'use client';

// Panel absen di HP: (1) lokasi GPS dibaca saat halaman ini terbuka saja, (2) selfie live dari
// kamera depan (tanpa pilihan galeri), (3) kirim. Server memeriksa ulang semuanya.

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

export function AbsenPanel({ jenis, lokasi, serverNow }: { jenis: 'masuk' | 'pulang'; lokasi: LokasiAbsen; serverNow: number }) {
  const [state, action, pending] = useActionState(absen, INITIAL_FORM);
  const [gps, setGps] = useState<Gps>({ tahap: 'mencari' });
  const [aman, setAman] = useState(true);
  const [kamera, setKamera] = useState<'mati' | 'menyala' | 'error'>('mati');
  const [kameraPesan, setKameraPesan] = useState('');
  const [foto, setFoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [jamKini, setJamKini] = useState<string>('');
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Jam mengikuti jam server (selisih dihitung sekali), hanya untuk tampilan.
  useEffect(() => {
    const offset = serverNow - Date.now();
    const fmt = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
    const tick = () => setJamKini(fmt.format(new Date(Date.now() + offset)).replaceAll('.', ':'));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [serverNow]);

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

  useEffect(() => () => streamRef.current?.getTracks().forEach((t) => t.stop()), []);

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
      matikanKamera();
      setFoto(null);
    }
  }, [state]);

  const bukaKamera = async () => {
    setKameraPesan('');
    if (foto) {
      URL.revokeObjectURL(foto.url);
      setFoto(null);
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 1280 } }, audio: false });
      streamRef.current = stream;
      setKamera('menyala');
    } catch (err) {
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

  const ambilFoto = () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = FOTO_W;
    canvas.height = FOTO_H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    // Potong tengah ke rasio 3:4, lalu cerminkan seperti yang dilihat di layar.
    const target = FOTO_W / FOTO_H;
    let sw = v.videoWidth;
    let sh = v.videoHeight;
    if (sw / sh > target) sw = Math.round(sh * target);
    else sh = Math.round(sw / target);
    const sx = (v.videoWidth - sw) / 2;
    const sy = (v.videoHeight - sh) / 2;
    ctx.translate(FOTO_W, 0);
    ctx.scale(-1, 1);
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
  const siap = Boolean(pos && diArea && akurat && foto && !pending);

  const kirim = () => {
    if (!pos || !foto) return;
    const fd = new FormData();
    fd.set('jenis', jenis);
    fd.set('lat', String(pos.lat));
    fd.set('lng', String(pos.lng));
    fd.set('akurasi', String(pos.akurasi));
    fd.set('foto', new File([foto.blob], 'selfie.jpg', { type: 'image/jpeg' }));
    startTransition(() => action(fd));
  };

  return (
    <div className="stack" style={{ gap: 14 }}>
      {!aman ? (
        <div className="alert warn" role="alert">
          Halaman ini dibuka tanpa HTTPS, jadi kamera dan lokasi diblokir browser. Buka alamat aplikasi yang diawali <strong>https://</strong>.
        </div>
      ) : null}

      <div className="card" aria-live="polite">
        <div className="steps">
          <span className={`step-n${pos && diArea && akurat ? ' done' : ''}`}>1</span>
          <div>
            <strong>Lokasi</strong>
            <div className="small muted">
              {gps.tahap === 'mencari'
                ? 'Mencari posisi GPS…'
                : gps.tahap === 'error'
                  ? gps.pesan
                  : `${pos!.jarakM === Number.POSITIVE_INFINITY ? 'Jauh' : `${pos!.jarakM.toLocaleString('id-ID')} m`} dari titik ${lokasi.nama} · akurasi ±${Math.round(pos!.akurasi)} m`}
            </div>
          </div>
          {gps.tahap === 'ok' ? (
            !akurat ? (
              <span className="pill warn">
                <span className="dot" />
                Kurang akurat
              </span>
            ) : diArea ? (
              <span className="pill in">
                <span className="dot" />
                Di area
              </span>
            ) : (
              <span className="pill out">
                <span className="dot" />
                Di luar area
              </span>
            )
          ) : (
            <span className="pill wait">
              <span className="dot" />
              {gps.tahap === 'error' ? 'Gagal' : 'Menunggu'}
            </span>
          )}
        </div>
        {pos && !diArea ? (
          <p className="small" style={{ margin: '10px 0 0', color: 'var(--bad)' }}>
            Absen hanya bisa dalam radius {lokasi.radiusM} m dari {lokasi.nama}.
          </p>
        ) : null}
        {pos && diArea && !akurat ? (
          <p className="small" style={{ margin: '10px 0 0', color: 'var(--warn)' }}>
            Akurasi GPS harus ±{lokasi.akurasiMaksM} m atau lebih baik. Pindah ke tempat terbuka dan tunggu beberapa detik.
          </p>
        ) : null}
      </div>

      <div className="card">
        <div className="steps" style={{ marginBottom: 12 }}>
          <span className={`step-n${foto ? ' done' : ''}`}>2</span>
          <div>
            <strong>Selfie</strong>
            <div className="small muted">Wajah terlihat jelas. Foto hanya bukti kehadiran, dihapus otomatis sesuai masa simpan.</div>
          </div>
          <span />
        </div>
        <div className="cam">
          {foto ? (
            <img src={foto.url} alt="Pratinjau selfie" />
          ) : kamera === 'menyala' ? (
            <video ref={videoRef} playsInline muted autoPlay aria-label="Kamera depan" />
          ) : (
            <div style={{ padding: 20 }}>
              <Icon name="camera" className="nav-icon" />
              <div style={{ marginTop: 6 }}>{kamera === 'error' ? kameraPesan : 'Kamera belum dibuka'}</div>
            </div>
          )}
          {kamera === 'menyala' ? <div className="cam-note">Posisikan wajah di tengah, lalu tekan Ambil foto.</div> : null}
        </div>
        <div className="row" style={{ marginTop: 10 }}>
          {kamera === 'menyala' ? (
            <button type="button" className="btn primary" onClick={ambilFoto} style={{ flex: 1 }}>
              <Icon name="camera" className="small-icon" /> Ambil foto
            </button>
          ) : (
            <button type="button" className="btn" onClick={bukaKamera} style={{ flex: 1 }}>
              <Icon name="camera" className="small-icon" /> {foto ? 'Ulangi selfie' : 'Buka kamera'}
            </button>
          )}
        </div>
      </div>

      {state.ok && state.message ? (
        <div className="alert good" role="status">
          {state.message}
        </div>
      ) : state.errors.length ? (
        <div className="alert bad" role="alert">
          {state.errors[0]}
        </div>
      ) : null}

      <button type="button" className={`btn block ${jenis === 'masuk' ? 'primary' : 'sun'}`} disabled={!siap} onClick={kirim}>
        {pending ? 'Mengirim…' : jenis === 'masuk' ? `Absen masuk · ${jamKini}` : `Absen pulang · ${jamKini}`}
      </button>
      <p className="small muted" style={{ textAlign: 'center', margin: 0 }}>
        Jam yang dicatat adalah jam server, bukan jam HP.
      </p>
    </div>
  );
}
