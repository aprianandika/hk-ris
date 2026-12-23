import type { Pengaturan } from '@/lib/db/repo';

/**
 * Pemberitahuan privasi absensi (UU 27/2022 tentang Pelindungan Data Pribadi; UU ITE Pasal 26:
 * penggunaan data pribadi lewat media elektronik harus atas persetujuan orangnya).
 * Teks ini draf operasional — minta HR/penasihat hukum perusahaan meninjaunya sebelum dipakai.
 */
export function PrivasiTeks({ p }: { p: Pengaturan }) {
  return (
    <div className="privacy">
      <p>
        HK-RIS adalah aplikasi absensi karyawan Hutan Kertas. Supaya kehadiran tercatat jujur dan adil, aplikasi ini memproses sebagian data
        pribadi Anda. Berikut yang perlu Anda ketahui sebelum memakainya.
      </p>
      <h2>Data yang diambil</h2>
      <ul>
        <li>
          <strong>Lokasi GPS</strong>, <em>hanya pada saat Anda menekan tombol absen masuk/pulang</em>. Aplikasi tidak melacak posisi Anda
          di luar momen itu, tidak berjalan di latar belakang, dan tidak merekam rute.
        </li>
        <li>
          <strong>Foto selfie</strong> saat absen, diambil langsung dari kamera sebagai bukti kehadiran. Foto <em>tidak</em> dipakai untuk
          pengenalan wajah otomatis dan tidak diolah menjadi data biometrik.
        </li>
        <li>
          <strong>Jam masuk dan pulang</strong> menurut jam server, serta identitas kepegawaian (NIK karyawan, nama, jabatan, jadwal shift).
        </li>
        <li>
          <strong>Foto profil</strong>, hanya bila Anda memasangnya sendiri. Tidak wajib dan tidak dipakai untuk memeriksa absen.
        </li>
      </ul>
      <h2>Tujuan</h2>
      <p>
        Hanya untuk administrasi kehadiran: memastikan absen dilakukan di area {p.lokasi.nama} (radius {p.lokasi.radiusM} m), menghitung
        keterlambatan, dan membuat laporan kehadiran bulanan. Data tidak dijual, tidak dipakai untuk promosi, dan tidak dibagikan ke pihak
        luar kecuali diwajibkan hukum.
      </p>
      <h2>Siapa yang bisa melihat</h2>
      <ul>
        <li>HR: jam, status, lokasi saat absen, dan foto selfie, untuk memeriksa dan mengoreksi absensi. Setiap kali HR membuka foto, tercatat di log audit.</li>
        <li>Foto profil: Anda sendiri dan HR.</li>
        <li>Owner: ringkasan kehadiran (jam dan status) saja, tanpa foto dan tanpa koordinat.</li>
        <li>Anda sendiri: riwayat absensi Anda di menu Riwayat.</li>
      </ul>
      <h2>Berapa lama disimpan</h2>
      <p>
        Foto selfie dihapus otomatis setelah <strong>{p.retensiFotoHari} hari</strong>. Foto profil disimpan sampai Anda menghapusnya di menu Saya
        atau akun Anda dinonaktifkan. Jam dan status kehadiran disimpan selama masa kerja
        untuk keperluan penggajian dan administrasi kepegawaian.
      </p>
      <h2>Hak Anda</h2>
      <ul>
        <li>Melihat data absensi Anda, dan meminta koreksi bila ada yang salah.</li>
        <li>Meminta salinan atau penghapusan foto Anda sebelum masa simpan habis.</li>
        <li>Menarik persetujuan. Bila Anda tidak bersedia absen dengan lokasi dan foto, HR akan menyediakan cara absen lain.</li>
      </ul>
      <p>
        Permintaan dan pertanyaan: <strong>{p.kontakData}</strong>.
      </p>
      <p className="small muted">Perangkat Anda akan meminta izin kamera dan lokasi. Izin itu bisa dicabut kapan saja dari pengaturan browser/HP.</p>
    </div>
  );
}
