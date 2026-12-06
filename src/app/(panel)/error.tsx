'use client';

/** Tampil bila halaman gagal dimuat, biasanya karena database tidak terjangkau. */
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="card" role="alert">
      <h2>Halaman gagal dimuat</h2>
      <p className="muted">
        Biasanya karena koneksi database terputus. Coba lagi sebentar; bila tetap gagal, buka <span className="mono">/healthz</span> untuk melihat
        status database.
      </p>
      {error.digest ? <p className="small muted mono">Kode: {error.digest}</p> : null}
      <button type="button" className="btn primary" onClick={reset}>
        Coba lagi
      </button>
    </div>
  );
}
