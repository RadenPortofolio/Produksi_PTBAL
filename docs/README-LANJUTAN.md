# Serah terima v7.1 (28 Des 2026)

## Sudah diperbaiki
1. Akun produksi: pindah mesin & prioritas tidak tersimpan ke cloud.
2. Gagal simpan dianggap berhasil; update 0 baris tidak terdeteksi.
3. Refresh realtime bisa menimpa perubahan yang belum terkirim.
4. Cache lokal lama bisa terkirim sebelum data cloud termuat.
5. JO di atas 1000 baris tidak termuat.
6. Hapus JO tampil "berhasil" walau gagal di cloud.
7. `truncate` di SQL 02 dinonaktifkan.
8. Baru: `03_v7_1_kunci_kolom.sql` (kunci kolom di server).

## Cara pasang
Jalankan SQL 03 di Supabase, lalu push semua berkas (`api/config.js` sudah di tempatnya) dan redeploy.

## Tambahan putaran 2 (v7.2)
- Aksi di dialog konfirmasi tidak lagi hilang saat data realtime masuk.
- Semua peran hanya mengirim kolom yang berubah; `steps` basi ditolak.
- Muat ulang saat HP aktif/online lagi; simpan gagal karena jaringan diulang otomatis.
- Undo dimatikan kalau ada perubahan dari perangkat lain.
- `supabase-js` dikunci di 2.120.0.

## Putaran 3 (v7.3)
- Tombol "Simulasi Impor ECOUNT" dan daftar operator demo (PIN 1234) dihapus.
- Log aktivitas baru dikirim setelah data tersimpan.
- Perubahan yang belum terkirim disimpan di perangkat dan dikirim ulang saat aplikasi dibuka lagi.
- Kiriman JO berjalan 10 sekaligus.

## Status uji
- Bridge: 6 pemeriksaan dengan Supabase tiruan, lolos.
- SQL 01-03: jalan di Postgres lokal (auth tiruan).
- Belum diuji di Supabase asli atau HP. `index.html` baru diperiksa sebagian.

## Sisa pekerjaan
- Uji tiap peran dengan akun asli.
- Kalau tombol simulasi pernah dipakai: hapus JO261227000000401 s.d. 404 (akun master), dan cek qty/tanggal JO261222000000119.
- Aplikasi tidak bisa dibuka tanpa internet; sinyal putus-putus saat dibuka bisa membuat logout.
- Cek klaim README v7: notifikasi, pratinjau scan, penghapusan upload PDF di modal scan.

## Prompt untuk AI berikutnya
"Baca README-LANJUTAN.md dan README v7, lalu kerjakan Sisa pekerjaan. Edit seperlunya, jangan tulis ulang index.html."

## Putaran 4 (v7.4): pembaca kertas JOB ORDER
- Parser baru `parsePtbalText` di index.html (PDF scan dan foto); bug PO dari kata "SETIAP OPERATOR" diperbaiki.
- Lolos pada OCR lokal halaman bersih dan foto tiruan ringan; foto buram masih bisa salah di customer dan nama barang.
- Belum diuji di browser/HP asli, dan baru dengan satu contoh JO.
- Berikutnya: uji foto kertas asli dan beberapa JO lain (multi item, multi halaman).
