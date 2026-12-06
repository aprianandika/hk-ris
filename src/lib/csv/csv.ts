/**
 * CSV untuk ekspor/impor (§10 B2). Ekspor selalu aman dibuka di spreadsheet:
 * - BOM UTF-8 di awal supaya Excel membaca huruf non-ASCII dengan benar;
 * - sel teks yang diawali `= + - @`, tab, atau CR diberi awalan `'` (cegah injeksi formula, OWASP);
 * - sel yang berisi pemisah, kutip, atau baris baru dibungkus kutip ganda (RFC 4180);
 * - baris diakhiri CRLF.
 * Angka (tipe number) tidak di-escape karena tidak bisa menjadi formula.
 */

export type CsvDelimiter = ',' | ';';
export type CsvCell = string | number | boolean | null | undefined;

export interface CsvColumn<T> {
  header: string;
  value(row: T): CsvCell;
}

export const CSV_BOM = '﻿';
const FORMULA_START = /^[=+\-@\t\r]/;

/** Escape satu sel. */
export function escapeCsvCell(value: CsvCell, delimiter: CsvDelimiter = ','): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
  if (typeof value === 'boolean') return value ? 'ya' : 'tidak';
  let text = value;
  if (FORMULA_START.test(text)) text = `'${text}`;
  if (text.includes(delimiter) || text.includes('"') || text.includes('\n') || text.includes('\r')) {
    text = `"${text.replaceAll('"', '""')}"`;
  }
  return text;
}

export function toCsv<T>(rows: readonly T[], columns: readonly CsvColumn<T>[], options: { delimiter?: CsvDelimiter; bom?: boolean } = {}): string {
  const delimiter = options.delimiter ?? ',';
  const line = (cells: CsvCell[]) => cells.map((c) => escapeCsvCell(c, delimiter)).join(delimiter);
  const out = [line(columns.map((c) => c.header)), ...rows.map((row) => line(columns.map((c) => c.value(row))))];
  return `${options.bom === false ? '' : CSV_BOM}${out.join('\r\n')}\r\n`;
}

