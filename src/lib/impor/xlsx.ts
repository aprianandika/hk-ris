// Pembaca .xlsx minimal (tanpa dependensi): ZIP (central directory) + zlib bawaan Node, lalu XML
// worksheet dibaca dengan regex. Cukup untuk template HK-RIS dan file dari Excel, Google Sheets,
// atau LibreOffice. Hanya nilai sel; format, rumus, dan gaya diabaikan (nilai cache rumus dipakai).

import { inflateRawSync } from 'node:zlib';

export type Sel = string | number | boolean | null;

const MAX_ENTRY = 20 * 1024 * 1024;

function unzip(buf: Buffer): Map<string, Buffer> {
  // Cari End Of Central Directory dari belakang.
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65_557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('Bukan file .xlsx yang valid');
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const out = new Map<string, Buffer>();
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('Struktur ZIP rusak');
    const method = buf.readUInt16LE(p + 10);
    const csize = buf.readUInt32LE(p + 20);
    const usize = buf.readUInt32LE(p + 24);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nameLen);
    p += 46 + nameLen + extraLen + commentLen;
    if (!/^(xl\/|\[Content_Types\])/.test(name) || usize > MAX_ENTRY) continue;
    const lNameLen = buf.readUInt16LE(local + 26);
    const lExtraLen = buf.readUInt16LE(local + 28);
    const start = local + 30 + lNameLen + lExtraLen;
    const raw = buf.subarray(start, start + csize);
    if (method === 0) out.set(name, Buffer.from(raw));
    else if (method === 8) out.set(name, inflateRawSync(raw, { maxOutputLength: MAX_ENTRY }));
  }
  return out;
}

const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
function decode(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (m, e: string) => {
    if (e[0] === '#') return String.fromCodePoint(e[1]?.toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    return ENT[e.toLowerCase()] ?? m;
  });
}

/** Gabungan semua <t> di dalam potongan XML (teks kaya dipecah per run). */
const texts = (xml: string): string => [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => decode(m[1] ?? '')).join('');

function colIndex(ref: string): number {
  const letters = /^[A-Z]+/.exec(ref)?.[0] ?? 'A';
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

/** Semua sheet: nama → baris → kolom (0-based). Sel kosong = null. */
export function bacaXlsx(buf: Buffer): Map<string, Sel[][]> {
  const files = unzip(buf);
  const str = (name: string) => files.get(name)?.toString('utf8');
  const workbook = str('xl/workbook.xml');
  if (!workbook) throw new Error('Bukan file Excel (.xlsx)');
  const rels = str('xl/_rels/workbook.xml.rels') ?? '';
  const target = new Map<string, string>();
  for (const m of rels.matchAll(/<Relationship\b([^>]*)\/?>/g)) {
    const attrs = m[1] ?? '';
    const id = /\bId="([^"]+)"/.exec(attrs)?.[1];
    const t = /\bTarget="([^"]+)"/.exec(attrs)?.[1];
    if (id && t) target.set(id, t.startsWith('/') ? t.slice(1) : `xl/${t.replace(/^\.\//, '')}`);
  }
  const shared: string[] = [];
  const ss = str('xl/sharedStrings.xml');
  if (ss) for (const m of ss.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)) shared.push(texts(m[1] ?? ''));

  const out = new Map<string, Sel[][]>();
  for (const m of workbook.matchAll(/<sheet\b([^>]*)\/?>/g)) {
    const attrs = m[1] ?? '';
    const name = decode(/\bname="([^"]*)"/.exec(attrs)?.[1] ?? '');
    const rid = /\br:id="([^"]+)"/.exec(attrs)?.[1] ?? /\bid="([^"]+)"/.exec(attrs)?.[1];
    const xml = rid ? str(target.get(rid) ?? '') : undefined;
    if (!name || !xml) continue;
    const rows: Sel[][] = [];
    for (const rm of xml.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
      const r = Number(/\br="(\d+)"/.exec(rm[1] ?? '')?.[1] ?? rows.length + 1) - 1;
      const row: Sel[] = [];
      for (const cm of (rm[2] ?? '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const a = cm[1] ?? '';
        const body = cm[2] ?? '';
        const ref = /\br="([A-Z]+\d+)"/.exec(a)?.[1];
        const c = ref ? colIndex(ref) : row.length;
        const type = /\bt="([^"]+)"/.exec(a)?.[1] ?? 'n';
        const v = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1];
        let val: Sel = null;
        if (type === 's') val = v !== undefined ? (shared[Number(v)] ?? null) : null;
        else if (type === 'inlineStr') val = texts(body);
        else if (type === 'str') val = v !== undefined ? decode(v) : null;
        else if (type === 'b') val = v === '1';
        else if (type === 'e') val = null;
        else if (v !== undefined && v !== '') val = Number(v);
        row[c] = val;
      }
      for (let i = 0; i < row.length; i++) row[i] ??= null;
      rows[r] = row;
    }
    for (let i = 0; i < rows.length; i++) rows[i] ??= [];
    out.set(name, rows);
  }
  return out;
}

/** Nomor seri tanggal Excel (sistem 1900) → "YYYY-MM-DD". */
export function serialKeTanggal(n: number): string {
  const ms = Math.round((n - 25569) * 86_400_000);
  return new Date(ms).toISOString().slice(0, 10);
}

/** Pecahan hari Excel (0.375) → "09:00". */
export function pecahanKeJam(n: number): string {
  const menit = Math.round((n - Math.floor(n)) * 1440) % 1440;
  return `${String(Math.floor(menit / 60)).padStart(2, '0')}:${String(menit % 60).padStart(2, '0')}`;
}
