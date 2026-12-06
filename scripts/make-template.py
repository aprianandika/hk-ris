"""Template Excel untuk mengisi data asli HK-RIS (karyawan, shift, akun HR/Owner, pengaturan).

    python scripts/make-template.py

Hasil: public/template/Template-Data-HK-RIS.xlsx (diunduh HR dari menu Karyawan → Impor).
Nama sheet dan judul kolom dibaca oleh src/lib/impor/template.ts — ubah keduanya bersamaan.
"""

from pathlib import Path

from openpyxl import Workbook
from openpyxl.comments import Comment
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.worksheet.datavalidation import DataValidation

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "template" / "Template-Data-HK-RIS.xlsx"

GREEN = "00674F"
YELLOW = "FFD00A"
INPUT_FILL = PatternFill("solid", fgColor="FFF6CC")  # sel yang diisi
HEAD_FILL = PatternFill("solid", fgColor=GREEN)
EXAMPLE_FILL = PatternFill("solid", fgColor="EEEEEE")
F = "Arial"
thin = Side(style="thin", color="D9D4C4")
BORDER = Border(left=thin, right=thin, top=thin, bottom=thin)
ROWS = 150  # baris siap isi per sheet

HARI = ["Tidak ada", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"]


def header(ws, cols, widths):
    for i, (title, note) in enumerate(cols, start=1):
        c = ws.cell(row=1, column=i, value=title)
        c.font = Font(name=F, bold=True, color="FFFFFF")
        c.fill = HEAD_FILL
        c.alignment = Alignment(vertical="center", wrap_text=True)
        c.border = BORDER
        if note:
            c.comment = Comment(note, "HK-RIS")
        ws.column_dimensions[c.column_letter].width = widths[i - 1]
    ws.row_dimensions[1].height = 30
    ws.freeze_panes = "A3"


def example(ws, values, formats):
    for i, v in enumerate(values, start=1):
        c = ws.cell(row=2, column=i, value=v)
        c.font = Font(name=F, italic=True, color="777777")
        c.fill = EXAMPLE_FILL
        c.border = BORDER
        c.number_format = formats[i - 1]


def inputs(ws, ncols, formats, start=3, rows=ROWS):
    for r in range(start, start + rows):
        for i in range(1, ncols + 1):
            c = ws.cell(row=r, column=i)
            c.fill = INPUT_FILL
            c.border = BORDER
            c.font = Font(name=F)
            c.number_format = formats[i - 1]


def build():
    wb = Workbook()

    # ── Petunjuk ────────────────────────────────────────────────────────────────────────────
    ws = wb.active
    ws.title = "Petunjuk"
    ws.column_dimensions["A"].width = 4
    ws.column_dimensions["B"].width = 110
    lines = [
        ("HK-RIS · Template data Hutan Kertas", "title"),
        ("Isi file ini, lalu unggah di HK-RIS: menu HR → Karyawan → Impor data. Bisa diunggah berulang: data yang sudah ada dilewati, tidak dobel.", ""),
        ("", ""),
        ("Cara mengisi", "h"),
        ("1. Sel berwarna kuning muda = diisi. Baris abu-abu bertanda CONTOH hanya contoh format dan tidak ikut diimpor — boleh dibiarkan.", ""),
        ("2. Sheet 'Shift': sesuaikan jam kerja asli (Pagi & Sore sudah terisi nilai bawaan aplikasi). Tambah baris untuk shift lain, mis. Event malam.", ""),
        ("3. Sheet 'Karyawan': satu baris per karyawan. Kolom Shift bawaan & Libur mingguan pakai pilihan (dropdown).", ""),
        ("4. Sheet 'Akun HR & Owner': orang yang memakai panel HR atau dashboard Owner (login username + password). Sheet ini HANYA diproses bila yang mengunggah adalah Admin HR; HR biasa harus mengosongkannya.", ""),
        ("5. Sheet 'Pengaturan': nama & kontak penanggung jawab data pribadi (ditampilkan ke karyawan di pemberitahuan privasi).", ""),
        ("", ""),
        ("Aturan isian", "h"),
        ("• NIK karyawan = nomor induk internal Hutan Kertas (BUKAN NIK KTP). Huruf/angka/titik/minus, 3–32 karakter, unik. Dipakai karyawan untuk login.", ""),
        ("• Mulai kerja: tanggal (mis. 2027-01-02). Hari sebelum tanggal ini tidak dihitung dalam laporan.", ""),
        ("• Jam shift ditulis JJ:MM, mis. 09:00 atau 22:00. Shift yang melewati tengah malam boleh (mulai 22:00, selesai 06:00).", ""),
        ("• Libur mingguan bawaan Hutan Kertas: Selasa (hari tutup). Dikosongkan = Selasa. Pilih 'Tidak ada' bila karyawan tidak punya libur tetap.", ""),
        ("• No. HP opsional; hanya dilihat HR.", ""),
        ("", ""),
        ("Setelah diimpor", "h"),
        ("• HK-RIS membuat PIN sementara (karyawan) dan password sementara (HR/Owner) lalu menampilkan lembar yang bisa dicetak SEKALI. Bagikan langsung ke orangnya; wajib diganti saat login pertama.", ""),
        ("• Saat login pertama karyawan membaca dan menyetujui pemberitahuan privasi (lokasi saat absen + selfie, foto dihapus otomatis 30 hari).", ""),
        ("", ""),
        ("Kerahasiaan", "h"),
        ("File ini berisi data pribadi karyawan. Simpan di folder terbatas, jangan dikirim ke grup chat, dan hapus salinan setelah impor selesai.", ""),
    ]
    for r, (text, kind) in enumerate(lines, start=1):
        c = ws.cell(row=r, column=2, value=text)
        c.alignment = Alignment(wrap_text=True, vertical="top")
        if kind == "title":
            c.font = Font(name=F, bold=True, size=16, color=GREEN)
        elif kind == "h":
            c.font = Font(name=F, bold=True, size=12, color=GREEN)
        else:
            c.font = Font(name=F, size=11)
    legend = ws.cell(row=len(lines) + 2, column=2, value="Keterangan warna: kuning muda = diisi · abu-abu = contoh (diabaikan) · hijau = judul kolom (jangan diubah)")
    legend.font = Font(name=F, italic=True, color="555555")
    ws.cell(row=len(lines) + 2, column=1).fill = INPUT_FILL

    # ── Shift ───────────────────────────────────────────────────────────────────────────────
    sh = wb.create_sheet("Shift")
    cols = [
        ("Nama shift", "Nama unik, mis. Pagi, Sore, Event malam."),
        ("Mulai (JJ:MM)", "Jam mulai, format 24 jam. Absen masuk dibuka 2 jam sebelumnya."),
        ("Selesai (JJ:MM)", "Jam selesai. Boleh lebih kecil dari jam mulai (lewat tengah malam)."),
        ("Toleransi telat (menit)", "Lewat dari jam mulai + toleransi = telat. 0–120."),
    ]
    header(sh, cols, [26, 16, 16, 24])
    fmts = ["@", "@", "@", "0"]
    example(sh, ["CONTOH Event malam", "18:00", "23:30", 10], fmts)
    inputs(sh, 4, fmts, rows=20)
    defaults = [("Pagi", "09:00", "17:00", 10), ("Sore", "14:00", "22:00", 10)]
    for r, row in enumerate(defaults, start=3):
        for i, v in enumerate(row, start=1):
            sh.cell(row=r, column=i, value=v)
    sh.cell(row=3, column=1).comment = Comment("Nilai bawaan HK-RIS (jam buka Hutan Kertas 10.00–22.00 menurut Google Maps). Sesuaikan dengan jadwal asli.", "HK-RIS")
    dv_tol = DataValidation(type="whole", operator="between", formula1="0", formula2="120", showErrorMessage=True, errorTitle="Toleransi", error="Isi angka 0–120 menit")
    sh.add_data_validation(dv_tol)
    dv_tol.add("D3:D22")

    # ── Karyawan ────────────────────────────────────────────────────────────────────────────
    k = wb.create_sheet("Karyawan")
    cols = [
        ("NIK karyawan", "Nomor induk internal Hutan Kertas (bukan NIK KTP). Unik; dipakai untuk login."),
        ("Nama lengkap", None),
        ("Jabatan", "Mis. Barista, Kasir, Cook, Server, Keamanan."),
        ("No. HP", "Opsional. Hanya dilihat HR."),
        ("Mulai kerja", "Tanggal mulai bekerja, mis. 2027-01-02."),
        ("Shift bawaan", "Pilih dari daftar (diambil dari sheet Shift)."),
        ("Libur mingguan", "Hari libur tetap. Kosong = Selasa (Hutan Kertas tutup)."),
    ]
    header(k, cols, [18, 30, 24, 18, 14, 22, 16])
    fmts = ["@", "@", "@", "@", "yyyy-mm-dd", "@", "@"]
    example(k, ["CONTOH-01", "Nama Karyawan", "Barista", "0812xxxxxxx", None, "Pagi", "Selasa"], fmts)
    k.cell(row=2, column=5, value="2027-01-02")
    inputs(k, 7, fmts)
    last = 2 + ROWS
    dv_shift = DataValidation(type="list", formula1="=Shift!$A$3:$A$22", allow_blank=True, showErrorMessage=True, errorTitle="Shift", error="Pilih shift yang ada di sheet Shift")
    dv_libur = DataValidation(type="list", formula1='"' + ",".join(HARI) + '"', allow_blank=True, showErrorMessage=True, errorTitle="Libur", error="Pilih dari daftar")
    dv_date = DataValidation(type="date", operator="between", formula1="DATE(2015,1,1)", formula2="DATE(2035,12,31)", allow_blank=True, showErrorMessage=True, errorTitle="Tanggal", error="Isi tanggal, mis. 2027-01-02")
    dv_nik = DataValidation(type="textLength", operator="between", formula1="3", formula2="32", allow_blank=True, showErrorMessage=True, errorTitle="NIK", error="NIK 3–32 karakter")
    for dv, rng in ((dv_shift, f"F3:F{last}"), (dv_libur, f"G3:G{last}"), (dv_date, f"E3:E{last}"), (dv_nik, f"A3:A{last}")):
        k.add_data_validation(dv)
        dv.add(rng)
    for r in range(3, last + 1):
        k.cell(row=r, column=7, value=None)

    # ── Akun HR & Owner ─────────────────────────────────────────────────────────────────────
    a = wb.create_sheet("Akun HR & Owner")
    cols = [
        ("Nama", None),
        ("Username", "Huruf kecil/angka/titik/minus, 3–64 karakter, mis. sari.hr"),
        ("Peran", "HR = kelola semua data & foto absen. Owner = dashboard saja (tanpa foto/lokasi)."),
        ("Jabatan", "Opsional."),
    ]
    header(a, cols, [30, 22, 12, 24])
    fmts = ["@", "@", "@", "@"]
    example(a, ["CONTOH Nama Pemilik", "contoh.owner", "Owner", "Pemilik"], fmts)
    inputs(a, 4, fmts, rows=15)
    dv_role = DataValidation(type="list", formula1='"HR,Owner"', allow_blank=True, showErrorMessage=True, errorTitle="Peran", error="Pilih HR atau Owner")
    a.add_data_validation(dv_role)
    dv_role.add("C3:C17")

    # ── Pengaturan ──────────────────────────────────────────────────────────────────────────
    p = wb.create_sheet("Pengaturan")
    p.column_dimensions["A"].width = 44
    p.column_dimensions["B"].width = 44
    p.column_dimensions["C"].width = 60
    rows = [
        ("Pengaturan", "Nilai", "Keterangan"),
        ("Penanggung jawab data pribadi", None, "Nama + WhatsApp/email kantor. Tampil di pemberitahuan privasi untuk karyawan. WAJIB diisi."),
        ("Nama lokasi", "Hutan Kertas", "Tampil di layar absen."),
        ("Lintang (latitude)", "-6.3633882", "Sumber: pin Google Maps Hutan Kertas (J8PJ+JJ Kutamekar, Ciampel), dicek 2026-11-04. Ubah hanya bila titik pusat area berbeda."),
        ("Bujur (longitude)", "107.3316122", "Sumber sama dengan lintang."),
        ("Radius absen (meter)", 250, "Keputusan pemilik 2026-12-06. 50–1000 m."),
        ("Masa simpan foto (hari)", 30, "Keputusan pemilik 2026-12-06. Foto selfie dihapus otomatis setelahnya. 7–365."),
    ]
    for r, (k1, v, note) in enumerate(rows, start=1):
        for i, val in enumerate((k1, v, note), start=1):
            c = p.cell(row=r, column=i, value=val)
            c.border = BORDER
            c.alignment = Alignment(wrap_text=True, vertical="top")
            if r == 1:
                c.font = Font(name=F, bold=True, color="FFFFFF")
                c.fill = HEAD_FILL
            else:
                c.font = Font(name=F, bold=(i == 1), color="555555" if i == 3 else "000000")
        if r > 1:
            p.cell(row=r, column=2).fill = INPUT_FILL
            p.cell(row=r, column=2).number_format = "@" if r in (2, 3, 4, 5) else "0"

    for ws_ in wb.worksheets:
        ws_.sheet_properties.tabColor = YELLOW if ws_.title in ("Karyawan", "Shift") else GREEN
    wb.active = wb.sheetnames.index("Petunjuk")
    OUT.parent.mkdir(parents=True, exist_ok=True)
    wb.save(OUT)
    print(OUT)


if __name__ == "__main__":
    build()
