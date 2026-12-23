import { initials, type Tone } from '@/lib/format';
import { wibTime } from '@/lib/hadir/waktu';
import { Icon, type NavIcon } from './nav-icons';

export function Badge({ tone = 'neutral', children }: { tone?: Tone; children: React.ReactNode }) {
  return <span className={`badge ${tone}`}>{children}</span>;
}

/** `timpa`: kartu pertama di bawahnya naik menimpa bidang hijau. */
export function PageHead({ crumbs, title, lead, actions, timpa }: { timpa?: boolean; crumbs?: string; title: string; lead?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className={`kotak page-head${timpa ? ' timpa' : ''}`}>
      <div>
        {crumbs ? <div className="crumbs">{crumbs}</div> : null}
        <h1>{title}</h1>
        {lead ? <p className="lead">{lead}</p> : null}
      </div>
      {actions ? <div className="row no-print">{actions}</div> : null}
    </div>
  );
}

export function Kpi({ value, label, tone, ikon, warna = 'good' }: { value: React.ReactNode; label: string; tone?: 'bad'; ikon: NavIcon; warna?: Tone }) {
  return (
    <div className={`card kpi ikon${tone ? ` ${tone}` : ''}`}>
      <span className={`ubin ${warna}`}>
        <Icon name={ikon} />
      </span>
      <div>
        <div className="value">{value}</div>
        <div className="label">{label}</div>
      </div>
    </div>
  );
}

/** Jam yang tercatat; kosong = tanda hubung biasa. */
export function Cap({ d }: { d: Date | null | undefined }) {
  return d ? <span className="stamp">{wibTime(d)}</span> : <span className="nol">–</span>;
}

/** Foto profil, atau inisial nama bila belum dipasang. */
export function Avatar({ nama, foto, className = '' }: { nama: string; foto?: string | null; className?: string }) {
  return (
    <span className={`avatar ${className}`.trim()} aria-hidden>
      {foto ? <img src={`/api/profil/${foto}`} alt="" loading="lazy" /> : initials(nama)}
    </span>
  );
}

/** Angka tabel: nol diredupkan supaya yang perlu dilihat menonjol. */
export function Angka({ n }: { n: number }) {
  return n === 0 ? <span className="nol">0</span> : <>{n}</>;
}

export function Meter({ value }: { value: number | null }) {
  return (
    <div className="meter" aria-hidden>
      <span style={{ width: `${Math.max(0, Math.min(100, value ?? 0))}%` }} />
    </div>
  );
}

export function Errors({ errors }: { errors?: string[] }) {
  if (!errors || errors.length === 0) return null;
  return (
    <div className="alert bad" role="alert">
      {errors.length === 1 ? (
        errors[0]
      ) : (
        <ul>
          {errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
