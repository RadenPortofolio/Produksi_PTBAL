# PT Berlian Artha Label — Sistem Produksi & Jadwal JO (v7 Production)

Dokumen ini merangkum **seluruh perbaikan dari v6 ke v7-prod**, daftar berkas yang perlu ditempatkan di proyek, serta langkah deploy **Supabase + Vercel** sampai siap dipakai tim operasional.

---

## 1. Daftar Lengkap Perbaikan (v6 → v7-prod)

### A. Keamanan Akses & Autentikasi Riil
1. **Kunci 1 Akun = 1 Peran (Hapus Simulasi Ganti Role):** Dropdown ganti peran di sidebar (`#roleSelect`) dan halaman Akun (`#akunRoleSelect`) dihapus total. Peran kini dikunci langsung dari tabel `public.user_profiles` di Supabase setelah login.
2. **Hapus Login Dummy & PIN 4-Digit HP:** Layar login contoh (`nama@email.com`), pintasan *"Contoh masuk sebagai..."*, dropdown ganti operator di header HP, dan layar PIN demo `1234` dihapus. Operator login memakai email & password resmi Supabase lalu langsung masuk ke daftar kerja divisinya.
3. **Database Bersih Tanpa Data Demo:** Fungsi pembuat 12 JO contoh (`makeSampleState`), tombol **Reset Data** di sidebar/Akun, serta pintasan uji coba (`Coba: 0640`, `Coba: 119`, `Uji Anti-Loncat`, `HNM12/0640`) dihapus total agar tidak mencemari data produksi nyata.
4. **Hapus JO Permanen Khusus `master`:** Di modal detail JO tersedia tombol merah **Hapus JO Permanen** yang hanya muncul dan diizinkan oleh RLS database untuk peran `master`.
5. **Perbaikan Kritis RLS Lantai Pabrik (`supabase-bridge.js`):**
   - Di versi sebelumnya, semua peran memakai `.upsert()` ke tabel `job_orders` sehingga peran lantai pabrik (`produksi`, `finishing`, `qc`, `gudang`) gagal simpan karena tidak punya izin `INSERT`.
   - Di v7-prod, peran lantai pabrik otomatis memakai **`.update()` khusus kolom progres** (`readiness`, `hold_reason`, `hold_note`, `gudang_diterima`, `terkirim`, `qty_baik_akhir`, `qty_reject_akhir`, `steps`), sementara `master` dan `ppic` tetap memakai `.upsert()`. Peran `sales` dan `tv` bersifat *read-only* murni.

### B. Anti-Salah Klik & Anti-Nyelonong (Lantai Pabrik)
6. **Pratinjau Hasil Scan JO Sebelum Eksekusi:** Ketika foto kertas JO terbaca cocok dengan JO di sistem, aplikasi tidak lagi langsung loncat diam-diam—melainkan menampilkan kartu pratinjau (Flight, No. JO, Customer, Qty, Mesin) dengan pilihan **Cek Lagi / Scan Ulang** atau **Buka JO Ini**.
7. **Modal Konfirmasi di Setiap Aksi Produksi:** Aksi **Mulai Kerja**, **Lanjut Kerja**, **Selesai / Serah**, **Terima Gudang**, **Kirim ke Customer**, **Tandai Material Siap**, dan **Keluar Akun** kini dilindungi dialog konfirmasi (**Cek Lagi** vs **Ya, Kirim Sekarang**).
8. **Hapus Opsi Upload PDF di Modal Scan HP:** Modal Scan kini fokus 100% ke **Foto Kertas JO** dan **Live Kamera** agar operator tidak bingung. Fitur **Upload PDF JO** tetap dipertahankan utuh di menu **Input JO (Desktop)** untuk PPIC/Master.

### C. Pengalaman Pengguna (UX), Visual & Realtime
9. **Lonceng Notifikasi Realtime (Desktop & HP):** Ikon lonceng dengan penghitung merah (*unread badge*) hadir di topbar Desktop dan header Mode HP, menampilkan riwayat pembaruan realtime (JO baru, status selesai/kirim, dan peringatan `BERHENTI` / `TAHAN` / `SCAN DITOLAK` dari perangkat lain).
10. **Status `⚙ DIKERJAKAN` Kuning Amber Tegas + Simbol Konsisten:**
    - `⚙ DIKERJAKAN` → kuning amber kontras tinggi (`.b-work`)
    - `✓ SELESAI` → hijau (`.b-ok`)
    - `⛔ BERHENTI` → merah (`.b-err`)
    - `⏳ MENUNGGU` → abu-abu netral (`.b-neu`)
11. **Daftar Kartu JO Visual di Bawah Area Scan HP:** Tab Scan/Cari di HP langsung menampilkan kartu JO antrean divisi dengan badge status, prioritas, ekor JO, qty, mesin, dan tanggal kirim sehingga operator bisa langsung mengetuk kartu tanpa harus mengetik manual.
12. **Kunci Auto-HP Hanya untuk Peran Lantai Pabrik:** Deteksi layar HP (`IS_PHONE`) kini hanya memaksa Mode HP jika peran memiliki izin menu `hp`. Akun `sales` atau `tv` yang membuka lewat ponsel tetap dapat mengakses menu resminya (Dashboard/Histori/Papan) dengan aman.

---

## 2. Susunan Berkas di Proyek (Jika Download Satu per Satu)

Jika Anda mengunduh berkas satu per satu (bukan ekstrak dari ZIP), susun folder repo seperti ini sebelum push ke GitHub / deploy ke Vercel:

```text
ptbal-produksi-online/
├── index.html
├── supabase-bridge.js
├── vercel.json
├── api/
│   └── config.js          <-- rename dari file "api_config.js" dan masukkan ke folder api/
├── 01_schema_ptbal.sql    (jalankan di Supabase SQL Editor, tidak wajib di-host)
├── 02_v7_clean_and_users.sql (jalankan di Supabase SQL Editor)
└── README-PERBAIKAN-DAN-DEPLOY-V7.md
```

> Jika Anda menggunakan berkas **`ptbal-produksi-online-v7-prod.zip`**, struktur folder `api/config.js` dan `.gitignore` sudah tersusun otomatis—cukup ekstrak lalu deploy.

---

## 3. Panduan Deploy Cepat (Supabase → Vercel)

### Langkah 1 — Setup Database di Supabase
1. Buka **Supabase Dashboard** proyek PT BAL → menu **SQL Editor** → **New query**.
2. Salin seluruh isi **`01_schema_ptbal.sql`**, lalu klik **Run**.
3. Masuk ke menu **Authentication → Users → Add user → Create new user** (centang **Auto Confirm User**) dan buat akun untuk setiap peran, misalnya:
   - `master@ptbal.local`
   - `ppic@ptbal.local`
   - `produksi@ptbal.local`
   - `finishing@ptbal.local`
   - `qc@ptbal.local`
   - `gudang@ptbal.local`
   - `sales@ptbal.local`
   - `tv@ptbal.local`
4. Buka kembali **SQL Editor**, salin isi **`02_v7_clean_and_users.sql`** (sesuaikan email bila berbeda), lalu klik **Run**. Pastikan hasil query terakhir menampilkan seluruh akun dengan `is_active = true`.

### Langkah 2 — Deploy ke Vercel
1. Pastikan seluruh berkas proyek (termasuk `api/config.js`) sudah ada di repository GitHub atau folder deploy Vercel.
2. Masuk ke **Vercel Project → Settings → Environment Variables**, tambahkan 2 variabel:
   - `SUPABASE_URL` → salin dari Supabase (**Project Settings → API → Project URL**)
   - `SUPABASE_ANON_KEY` → salin dari Supabase (**Project Settings → API → anon public key**)
3. Klik **Redeploy** (tanpa build cache jika sebelumnya memakai versi lama).

### Langkah 3 — Checklist Uji Cepat Setelah Live
- [ ] Login dengan akun `ppic` → impor 1 file Excel/PDF JO di menu **Input JO** → pastikan muncul di **Papan Produksi**.
- [ ] Login dengan akun `produksi` di HP → tidak ada layar PIN/pilihan role → pastikan bisa klik **Tandai Material Siap** dan **Mulai Kerja** (muncul konfirmasi *Cek Lagi* vs *Ya, Kirim Sekarang*), status berubah jadi **`⚙ DIKERJAKAN`** kuning amber, dan tersimpan tanpa error RLS.
- [ ] Cek layar Desktop `ppic` → ikon lonceng **Notif** bertambah otomatis secara realtime.
- [ ] Login dengan akun `sales` di HP → tetap bisa membuka **Dashboard** & **Histori** (tidak dipaksa ke Mode HP).
- [ ] Login dengan akun `master` → buka detail JO → pastikan tombol **Hapus JO Permanen** berfungsi untuk membersihkan JO uji coba.
