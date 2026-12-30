# v7.4 (30 Des 2026): tinta & status mesin, laporan kendala, hot cut 4 tipe, jadwal, double confirm

## Cara pasang (urutan penting)
1. Supabase > SQL Editor: jalankan `database/05_tinta_status_mesin.sql` (sekali, aman diulang, tidak menghapus data).
2. Push semua berkas, lalu redeploy di Vercel.
3. Login PPIC: Antrean Mesin > Pengaturan Mesin, isi tinta dan status tiap mesin.

Bila kode dipasang sebelum SQL 05, fitur lama tetap jalan. Isian tinta dan laporan kendala mesin ditolak dengan pesan yang jelas.

## Berkas baru
- `database/05_tinta_status_mesin.sql`: kolom baru, daftar mesin lengkap, kunci hak akses mesin
- `js/app/12g-mesin-tinta-kendala.js`: aturan mesin & tinta, tipe hot cut, laporan kendala, double confirm
- `js/app/15c-tinta-atur-mesin.js`: Pengaturan Mesin, Isi Tinta, Atur ke Mesin, Siapkan Semua JO
- `js/app/16c-jadwal-gantt.js`: Gantt chart & kalender
- `css/10-tinta-kendala-jadwal.css`

## Berkas yang diubah
index.html; js/app 03, 04, 06, 08, 12a, 12b, 12c, 12d, 12f, 15, 15b, 18, 18b, 19, 19a; js/cloud 01, 03, 05, 07.

## Yang mudah diubah (bagian atas 12g dan 16c)
- `PP.LANJUT_HANYA_PPIC`: `false` bila TL boleh melanjutkan sendiri JO yang berhenti
- `PP.ALASAN_KENDALA_JO`, `PP.TEKS_LAPORAN_TERKIRIM`, `PP.TEKS_DOUBLE_CONFIRM`
- `PP.HARI_LIBUR`: hari yang dilewati di jadwal (bawaan: Minggu)

## Hak akses
- Mengaktifkan mesin & mengganti tinta: PPIC / Master. TL hanya bisa melaporkan kendala (dikunci juga di server).
- Melanjutkan JO yang berhenti: PPIC / Master (dikunci di tampilan, belum di server).

## Bug lama yang ikut diperbaiki
- Papan Produksi di laptop error untuk TL Finishing / QC / Logistik.
- "Mesin 10" bisa terbaca sebagai "Mesin 1".
- Data mesin lama di satu perangkat bisa menimpa data mesin terbaru di cloud.
