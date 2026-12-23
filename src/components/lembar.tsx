/** Halaman tunggal di luar kerangka aplikasi: lembar putih dengan kepala hijau di atas kertas kalender. */
export function Lembar({ judul, lebar, bawah, children }: { judul: string; lebar?: boolean; bawah?: React.ReactNode; children: React.ReactNode }) {
  return (
    <main className="poster">
      <div className={`lembar${lebar ? ' lebar' : ''}`}>
        <div className="kotak sel-kepala">
          <h1>{judul}</h1>
          <img src="/brand/hk-logo-white.svg" alt="Hutan Kertas" width={92} height={45} />
        </div>
        <div className="isi">{children}</div>
      </div>
      {bawah ? <p className="catatan-bawah">{bawah}</p> : null}
    </main>
  );
}
