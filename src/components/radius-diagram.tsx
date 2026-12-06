import { cosPoly, EARTH_RADIUS_M } from '@/lib/hadir/geo';

interface LocationPoint {
  name: string;
  latE6: number;
  lngE6: number;
  radiusM: number;
}

/**
 * Diagram radius lokasi (disalin dari FisioKu): SVG sederhana, bukan peta (tanpa ubin eksternal). Titik pusat,
 * lingkaran radius, skala meter, arah utara, dan titik uji (bila ada). Bentuk penanda titik uji
 * berbeda untuk di dalam (centang) dan di luar (silang); keterangan lengkap ada di figcaption.
 */

export interface DiagramTest {
  latE6: number;
  lngE6: number;
  within: boolean;
  distanceM: number;
  pointName: string | null;
}

const VIEW = 240;
const CENTER = 120;
/** Jari-jari bingkai (px) untuk jangkauan terjauh yang ditampilkan. */
const FRAME = 92;
const NICE = [5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000, 20000, 50000];
const E6_TO_RAD = 3.141592653589793 / 180_000_000;

/** Selisih timur (dx) dan utara (dy) dalam meter, pendekatan yang sama dengan geofence shared. */
function offsetM(from: { latE6: number; lngE6: number }, to: { latE6: number; lngE6: number }) {
  const meanLat = ((from.latE6 + to.latE6) / 2) * E6_TO_RAD;
  return { dx: (to.lngE6 - from.lngE6) * E6_TO_RAD * cosPoly(meanLat) * EARTH_RADIUS_M, dy: (to.latE6 - from.latE6) * E6_TO_RAD * EARTH_RADIUS_M };
}

/** "150 m", "1,5 km" (koma desimal Indonesia; tanpa Intl supaya server & klien identik). */
export const formatMeters = (m: number): string => (m >= 1000 ? `${(m / 1000).toFixed(1).replace(/\.0$/, '').replace('.', ',')} km` : `${Math.round(m)} m`);

export function RadiusDiagram({ point, test }: { point: LocationPoint; test?: DiagramTest | null }) {
  const radius = Math.max(1, point.radiusM);
  const off = test ? offsetM(point, test) : null;
  const testDist = off ? Math.sqrt(off.dx * off.dx + off.dy * off.dy) : 0;
  const cap = radius * 8;
  const extent = Math.max(radius * 1.25, Math.min(testDist, cap) * 1.15);
  const pxPerM = FRAME / extent;
  const r = radius * pxPerM;

  // Titik uji terlalu jauh: penanda ditempel di tepi bingkai searah titik sebenarnya.
  let marker: { x: number; y: number; clipped: boolean } | null = null;
  if (off) {
    const clipped = testDist > cap;
    const scale = clipped ? (FRAME + 14) / testDist : pxPerM;
    marker = { x: CENTER + off.dx * scale, y: CENTER - off.dy * scale, clipped };
  }

  const target = extent * 0.5;
  const bar = [...NICE].reverse().find((n) => n <= target) ?? NICE[0] ?? 10;
  const barPx = bar * pxPerM;

  const caption = [
    `${point.name || 'Titik absen'}: radius ${formatMeters(radius)}.`,
    test
      ? `Titik uji berjarak ${formatMeters(test.distanceM)}${test.pointName && test.pointName !== point.name ? ` dari titik terdekat ${test.pointName}` : ''}, ${test.within ? 'di dalam radius' : 'di luar radius'}.${marker?.clipped ? ' Titik uji berada di luar bingkai; penanda ditempel di tepi searah lokasinya.' : ''}`
      : 'Belum ada titik uji.',
    `Skala garis bawah: ${formatMeters(bar)}. Utara di atas.`,
  ].join(' ');

  return (
    <figure className="rd">
      <svg viewBox={`0 0 ${VIEW} ${VIEW}`} className="rd__svg" aria-hidden="true" focusable="false">
        <rect x="0.5" y="0.5" width={VIEW - 1} height={VIEW - 1} rx="8" className="rd__frame" />
        <line x1={CENTER} y1="16" x2={CENTER} y2={VIEW - 16} className="rd__axis" />
        <line x1="16" y1={CENTER} x2={VIEW - 16} y2={CENTER} className="rd__axis" />
        <circle cx={CENTER} cy={CENTER} r={r} className="rd__area" />
        <line x1={CENTER} y1={CENTER} x2={CENTER + r} y2={CENTER} className="rd__radius" />
        <text x={CENTER + r / 2} y={CENTER - 6} textAnchor="middle" className="rd__label">
          {formatMeters(radius)}
        </text>
        <circle cx={CENTER} cy={CENTER} r="4.5" className="rd__center" />
        {/* Arah utara */}
        <path d={`M${VIEW - 24} 34 L${VIEW - 18} 20 L${VIEW - 12} 34 Z`} className="rd__north" />
        <text x={VIEW - 18} y="48" textAnchor="middle" className="rd__label">
          U
        </text>
        {/* Skala */}
        <g transform={`translate(16 ${VIEW - 22})`}>
          <path d={`M0 -5 V0 H${barPx} V-5`} className="rd__scale" />
          <text x="0" y="14" className="rd__label">
            0
          </text>
          <text x={barPx} y="14" textAnchor="middle" className="rd__label">
            {formatMeters(bar)}
          </text>
        </g>
        {marker && test ? (
          <g transform={`translate(${marker.x} ${marker.y})`} className={test.within ? 'rd__test is-in' : 'rd__test is-out'}>
            <circle r="8" className="rd__test-dot" />
            {test.within ? <path d="M-4 0 L-1 3 L4 -3" className="rd__test-mark" /> : <path d="M-3.5 -3.5 L3.5 3.5 M3.5 -3.5 L-3.5 3.5" className="rd__test-mark" />}
          </g>
        ) : null}
      </svg>
      <figcaption className="rd__caption">{caption}</figcaption>
    </figure>
  );
}
