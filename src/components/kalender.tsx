import type { Tone } from '@/lib/format';
import { HARI_PENDEK, longDate, weekday } from '@/lib/hadir/waktu';

export interface SelKalender {
  tanggal: string;
  /** Kosong = belum lewat atau belum mulai kerja. */
  label?: string;
  tone?: Tone;
}

/** Kotak kalender Senin–Minggu. Hari ini kotak hijau; warna lain = status hari itu. */
export function Kalender({ sel, hariIni, href }: { sel: SelKalender[]; hariIni: string; href?: (tanggal: string) => string }) {
  const kosong = sel[0] ? (weekday(sel[0].tanggal) + 6) % 7 : 0;
  return (
    <div>
      <div className="kal-hari" aria-hidden>
        {[1, 2, 3, 4, 5, 6, 0].map((d) => (
          <span key={d}>{HARI_PENDEK[d]}</span>
        ))}
      </div>
      <div className="kal">
        {Array.from({ length: kosong }, (_, i) => (
          <span key={`k${i}`} />
        ))}
        {sel.map((s) => {
          const kelas = [s.tanggal === hariIni ? 'kini' : '', s.label ? (s.tone ?? '') : 'nanti'].join(' ').trim();
          const teks = `${longDate(s.tanggal)}${s.label ? `: ${s.label}` : ''}`;
          const n = Number(s.tanggal.slice(8, 10));
          return href && s.label ? (
            <a key={s.tanggal} href={href(s.tanggal)} className={kelas} aria-label={teks} title={teks}>
              {n}
            </a>
          ) : (
            <span key={s.tanggal} className={kelas} title={teks}>
              {n}
            </span>
          );
        })}
      </div>
    </div>
  );
}
