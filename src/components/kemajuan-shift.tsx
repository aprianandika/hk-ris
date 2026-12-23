'use client';

import { useEffect, useState } from 'react';
import { durasi } from '@/lib/hadir/waktu';

/** Selama masih bekerja: sudah berapa lama, dan berapa lagi shift selesai. Waktu mengikuti jam server. */
export function KemajuanShift({ serverNow, masuk, selesai }: { serverNow: number; masuk: number; selesai: number | null }) {
  const [saat, setSaat] = useState(serverNow);
  useEffect(() => {
    const offset = serverNow - Date.now();
    const segarkan = () => setSaat(Date.now() + offset);
    const t = setInterval(segarkan, 15_000);
    document.addEventListener('visibilitychange', segarkan);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', segarkan);
    };
  }, [serverNow]);
  const menit = (ms: number) => Math.max(0, Math.floor(ms / 60_000));
  const sisa = selesai === null ? null : menit(selesai - saat + 59_999);
  const bagian = selesai === null || selesai <= masuk ? 1 : Math.min(1, Math.max(0, (saat - masuk) / (selesai - masuk)));
  return (
    <div className="maju">
      <div className="maju-teks small">
        <span>
          <i className="hidup" aria-hidden />
          Sudah kerja <strong className="num">{durasi(menit(saat - masuk))}</strong>
        </span>
        {sisa === null ? null : <span className="muted num">{sisa > 0 ? `${durasi(sisa)} lagi selesai` : 'Jam shift sudah selesai'}</span>}
      </div>
      {selesai === null ? null : (
        <div className="maju-jalur" aria-hidden>
          <span style={{ transform: `scaleX(${bagian})` }} />
        </div>
      )}
    </div>
  );
}
