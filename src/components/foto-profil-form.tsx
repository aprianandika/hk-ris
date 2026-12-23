'use client';

// Pilih foto (galeri atau kamera HP), geser dan perbesar di dalam lingkaran, lalu simpan.
// Yang dikirim hanya hasil potongan 512×512; lokasi dan data lain di file asli tidak ikut.

import { startTransition, useActionState, useEffect, useRef, useState } from 'react';
import { hapusFotoProfil, simpanFotoProfil } from '@/app/actions/profil';
import { INITIAL_FORM } from '@/lib/form-state';
import { Icon } from './nav-icons';
import { Errors } from './ui';

const BINGKAI = 264;
const HASIL = 512;
const ZOOM_MAKS = 3;

type Gambar = { url: string; el: HTMLImageElement; w: number; h: number };

export function FotoProfilForm({ foto, inisial }: { foto: string | null; inisial: string }) {
  const [simpan, kirimSimpan, menyimpan] = useActionState(simpanFotoProfil, INITIAL_FORM);
  const [hapus, kirimHapus, menghapus] = useActionState(hapusFotoProfil, INITIAL_FORM);
  const [g, setG] = useState<Gambar | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [galat, setGalat] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const seret = useRef<{ id: number; x: number; y: number } | null>(null);
  const sibuk = menyimpan || menghapus;

  useEffect(() => () => void (g && URL.revokeObjectURL(g.url)), [g]);

  const skala = (z: number, gb = g) => (gb ? (BINGKAI / Math.min(gb.w, gb.h)) * z : 1);
  /** Foto tidak boleh digeser sampai lingkarannya kosong. */
  const batasi = (x: number, y: number, z: number) => {
    if (!g) return { x: 0, y: 0 };
    const mx = Math.max(0, (g.w * skala(z) - BINGKAI) / 2);
    const my = Math.max(0, (g.h * skala(z) - BINGKAI) / 2);
    return { x: Math.min(mx, Math.max(-mx, x)), y: Math.min(my, Math.max(-my, y)) };
  };

  const pilih = (file: File | undefined) => {
    if (!file) return;
    setGalat('');
    const url = URL.createObjectURL(file);
    const el = new Image();
    el.onload = () => {
      setG({ url, el, w: el.naturalWidth, h: el.naturalHeight });
      setZoom(1);
      setPos({ x: 0, y: 0 });
    };
    el.onerror = () => {
      URL.revokeObjectURL(url);
      setGalat('Foto ini tidak bisa dibuka. Pilih foto JPG atau PNG.');
    };
    el.src = url;
  };

  const ubahZoom = (z: number) => {
    setPos((p) => batasi((p.x * z) / zoom, (p.y * z) / zoom, z));
    setZoom(z);
  };

  const kirim = () => {
    if (!g) return;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = HASIL;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const k = HASIL / BINGKAI;
    const w = g.w * skala(zoom) * k;
    const h = g.h * skala(zoom) * k;
    ctx.fillStyle = '#fff'; // PNG transparan
    ctx.fillRect(0, 0, HASIL, HASIL);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(g.el, HASIL / 2 + pos.x * k - w / 2, HASIL / 2 + pos.y * k - h / 2, w, h);
    canvas.toBlob(
      (blob) => {
        if (!blob) return setGalat('Foto gagal diproses. Coba foto lain.');
        const fd = new FormData();
        fd.set('foto', new File([blob], 'profil.jpg', { type: 'image/jpeg' }));
        startTransition(() => kirimSimpan(fd));
      },
      'image/jpeg',
      0.85,
    );
  };

  return (
    <div className="card foto-profil">
      <input
        ref={input}
        id="pilih-foto"
        type="file"
        accept="image/*"
        className="sr-only"
        tabIndex={-1}
        aria-label="Pilih foto profil"
        onChange={(e) => {
          pilih(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      {g ? (
        <>
          <div
            className="bingkai geser"
            tabIndex={0}
            role="group"
            aria-label="Geser foto dengan jari atau tombol panah"
            onPointerDown={(e) => {
              if (seret.current || sibuk) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              seret.current = { id: e.pointerId, x: e.clientX - pos.x, y: e.clientY - pos.y };
            }}
            onPointerMove={(e) => {
              const s = seret.current;
              if (s?.id === e.pointerId) setPos(batasi(e.clientX - s.x, e.clientY - s.y, zoom));
            }}
            onPointerUp={() => (seret.current = null)}
            onPointerCancel={() => (seret.current = null)}
            onKeyDown={(e) => {
              const d = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] }[e.key];
              if (!d) return;
              e.preventDefault();
              setPos((p) => batasi(p.x + d[0]!, p.y + d[1]!, zoom));
            }}
          >
            <img
              src={g.url}
              alt="Pratinjau foto profil"
              draggable={false}
              style={{ width: g.w * skala(zoom), height: g.h * skala(zoom), transform: `translate(-50%, -50%) translate(${pos.x}px, ${pos.y}px)` }}
            />
          </div>
          <p className="small muted">Geser foto untuk mengatur posisi</p>
          <label className="perbesar">
            <span className="small">Perbesar</span>
            <input type="range" min={1} max={ZOOM_MAKS} step={0.01} value={zoom} disabled={sibuk} onChange={(e) => ubahZoom(Number(e.target.value))} />
          </label>
          <Errors errors={galat ? [galat] : simpan.errors} />
          <button type="button" className="btn primary block" disabled={sibuk} onClick={kirim}>
            {menyimpan ? 'Menyimpan…' : 'Simpan foto'}
          </button>
          <button type="button" className="btn lebar" disabled={sibuk} onClick={() => input.current?.click()}>
            Pilih foto lain
          </button>
          <button type="button" className="btn lebar polos" disabled={sibuk} onClick={() => setG(null)}>
            Batal
          </button>
        </>
      ) : (
        <>
          <div className="bingkai">{foto ? <img src={`/api/profil/${foto}`} alt="Foto profil sekarang" className="penuh" /> : <span aria-hidden>{inisial}</span>}</div>
          <p className="small muted">Foto ini terlihat oleh Anda dan HR. Memasangnya tidak wajib.</p>
          <Errors errors={galat ? [galat] : hapus.errors} />
          <button type="button" className="btn primary block" disabled={sibuk} onClick={() => input.current?.click()}>
            <Icon name="camera" /> {foto ? 'Ganti foto' : 'Pilih foto'}
          </button>
          {foto ? (
            <button
              type="button"
              className="btn lebar danger"
              disabled={sibuk}
              onClick={() => {
                if (window.confirm('Hapus foto profil Anda?')) startTransition(() => kirimHapus());
              }}
            >
              {menghapus ? 'Menghapus…' : 'Hapus foto'}
            </button>
          ) : null}
        </>
      )}
    </div>
  );
}
