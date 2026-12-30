# Peta folder: mau ubah apa, buka file mana

| Mau ubah | File |
|---|---|
| Login (form & tampilan) | js/cloud/02-login.js |
| Sesi login, mulai aplikasi cloud | js/cloud/06-sesi-mulai.js |
| Keluar akun, hapus JO | js/cloud/07-aksi-keluar.js |
| Ambil / simpan / realtime | js/cloud/03, 05, 04 |
| Peran, menu per peran, mesin, alasan hold | js/app/02-konstanta-helper.js |
| Simpan lokal, toast, popup | js/app/04-simpan-toast-modal.js |
| Scan & baca kertas JO | js/app/05-scan-baca-jo.js |
| Menu / navigasi | js/app/06-menu-navigasi.js |
| **Dashboard** | js/app/19-redesign-v6.js |
| **Papan produksi** | js/app/19-redesign-v6.js |
| Input JO, impor Excel | js/app/08, 14 |
| Detail JO | js/app/13-detail-jo.js |
| Antrean & kesiapan material | js/app/09, 15 |
| HP operator (di ponsel) | js/app/18-render-utama.js |
| Mode HP (di desktop) | js/app/16-mode-hp.js |
| Lacak, laporan, akun | js/app/17, 10, 11 |
| Tampilan / warna | css/ (04 menimpa 01–03) |
| Database | database/ (dijalankan di Supabase) |

## Awas, jangan salah edit
- `renderDashboard` di 07 dan 18 sudah **tidak dipakai**; yang tampil versi 19.
- `renderPapan` di 12 sudah **tidak dipakai**; yang tampil versi 19.
- `renderHp` di 16 ditimpa 18 khusus ponsel.

## Aturan
- Urutan `<script>` dan `<link>` di index.html jangan diacak.
- Variabel sekarang dipakai bersama antar file, jadi jangan buat nama yang sama di dua file.
- Struktur folder di README v7 (folder docs/) adalah susunan lama.

## Tambahan v7.4
- `js/app/12g`: aturan mesin, tinta, hot cut, kendala, double confirm
- `js/app/15c`: Pengaturan Mesin, Isi Tinta, Atur ke Mesin, Siapkan Semua JO
- `js/app/16c`: Jadwal (Gantt & kalender)
- `css/10`: tampilan untuk ketiganya
- `database/05`: jalankan sebelum deploy. Lihat `docs/README-V7.4-TINTA-KENDALA-JADWAL.md`
