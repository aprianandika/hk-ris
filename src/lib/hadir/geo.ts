/**
 * Geometri lokasi kehadiran (disalin dari FisioKu fh-hris/packages/shared/src/core/geo.ts) tanpa fungsi transendental: hasilnya identik di V8 dan Hermes.
 * - Koordinat dalam mikroderajat (integer), mis. -6.334 → -6334000.
 * - Jarak memakai pendekatan equirectangular dengan kosinus polinomial (deret Taylor 6 suku),
 *   akurat untuk |lintang| < 30° (Indonesia −11…+6) dan jarak puluhan km (galat jauh < 0,1%).
 * - Hanya + − × ÷ dan Math.sqrt, yang dibulatkan benar menurut IEEE 754.
 */

export interface GeoPointE6 {
  latE6: number;
  lngE6: number;
}

/** Radius rata-rata bumi (IUGG), meter. */
export const EARTH_RADIUS_M = 6371008.8;
const PI = 3.141592653589793;
const E6_TO_RAD = PI / 180_000_000;
/** Batas lintang yang masih akurat untuk kosinus polinomial. */
export const MAX_ABS_LAT_E6 = 30_000_000;

/** cos(x) lewat deret Taylor sampai x¹⁰ (bentuk Horner); galat < 1e-12 untuk |x| ≤ 0,53 rad. */
export function cosPoly(x: number): number {
  const x2 = x * x;
  return 1 - (x2 / 2) * (1 - (x2 / 12) * (1 - (x2 / 30) * (1 - (x2 / 56) * (1 - x2 / 90))));
}

const checkPoint = (p: GeoPointE6) => {
  if (!Number.isFinite(p.latE6) || !Number.isFinite(p.lngE6)) throw new RangeError('Koordinat tidak valid');
  if (Math.abs(p.latE6) >= MAX_ABS_LAT_E6) throw new RangeError('Lintang di luar ±30°');
};

/** Jarak dua titik dalam meter (dibulatkan ke meter terdekat). */
export function distanceM(a: GeoPointE6, b: GeoPointE6): number {
  checkPoint(a);
  checkPoint(b);
  let dLng = b.lngE6 - a.lngE6;
  // Lintas garis tanggal (tidak terjadi di Indonesia, tetapi tetap benar).
  if (dLng > 180_000_000) dLng -= 360_000_000;
  else if (dLng < -180_000_000) dLng += 360_000_000;
  const meanLat = ((a.latE6 + b.latE6) / 2) * E6_TO_RAD;
  const x = dLng * E6_TO_RAD * cosPoly(meanLat);
  const y = (b.latE6 - a.latE6) * E6_TO_RAD;
  return Math.round(EARTH_RADIUS_M * Math.sqrt(x * x + y * y));
}

export interface NamedRadiusPoint extends GeoPointE6 {
  name: string;
  radiusM: number;
}

export interface NearestResult<P extends NamedRadiusPoint> {
  /** Titik di dalam radiusnya yang terdekat; bila tidak ada, titik terdekat. null bila daftar kosong. */
  point: P | null;
  distanceM: number;
  /** Di dalam radius salah satu titik (batas radius termasuk). */
  within: boolean;
}

export function nearestPoint<P extends NamedRadiusPoint>(points: readonly P[], p: GeoPointE6): NearestResult<P> {
  let best: { point: P; d: number } | null = null;
  let bestInside: { point: P; d: number } | null = null;
  for (const point of points) {
    const d = distanceM(point, p);
    if (!best || d < best.d) best = { point, d };
    if (d <= point.radiusM && (!bestInside || d < bestInside.d)) bestInside = { point, d };
  }
  const hit = bestInside ?? best;
  return { point: hit?.point ?? null, distanceM: hit?.d ?? 0, within: bestInside !== null };
}

