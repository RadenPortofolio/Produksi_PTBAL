-- ============================================================================
-- PT Berlian Artha Label — Bersihkan Data Demo & Daftarkan Peran User (v7-prod)
--
-- LANGKAH SEBELUM MENJALANKAN FILE INI:
-- 1. Pastikan 01_schema_ptbal.sql sudah dijalankan.
-- 2. Buka Supabase Dashboard -> Authentication -> Users -> Add User (Create new user)
--    dan buat akun email + password untuk masing-masing divisi (centang "Auto Confirm User").
-- 3. Sesuaikan alamat email di bawah jika berbeda, lalu klik RUN.
-- ============================================================================

-- 1. BERSIHKAN DATA DEMO LAMA (database siap pakai produksi 100% bersih)
-- BAHAYA: menghapus SEMUA JO & log. Aktifkan hanya sekali sebelum produksi.
-- truncate table public.job_orders, public.activity_logs restart identity;

-- Pastikan pengaturan & mesin standar tetap ada
insert into public.app_settings (key, value)
values ('priorityDays', '{"days": 7}'::jsonb)
on conflict (key) do update set value = excluded.value, updated_at = now();

-- 2. PETAKAN AKUN AUTH KE PERAN TERKUNCI (user_profiles)
-- Ubah daftar email di blok VALUES di bawah sesuai akun yang Anda buat di Authentication -> Users
with akun_target (email, full_name, role, divisi, mesin) as (
  values
    ('master@ptbal.local',    'Master Account PT BAL',   'master',    'Semua',     'Kantor Pusat'),
    ('ppic@ptbal.local',      'Admin / TL PPIC',         'ppic',      'PPIC',      'Meja PPIC'),
    ('produksi@ptbal.local',  'Tim Produksi (Cetak)',    'produksi',  'Produksi',  'Flexo / Woven'),
    ('finishing@ptbal.local', 'Tim Finishing',           'finishing', 'Finishing', 'Centre Fold / HC'),
    ('qc@ptbal.local',        'Tim QC',                  'qc',        'QC',        'Meja QC'),
    ('gudang@ptbal.local',    'Tim Gudang',              'gudang',    'Gudang',    'Gudang Kirim'),
    ('sales@ptbal.local',     'Tim Sales / CS',          'sales',     'Sales',     'Kantor Sales'),
    ('tv@ptbal.local',        'TV Display Pabrik',       'tv',        'TV',        'Layar Papan Produksi')
)
insert into public.user_profiles (id, email, full_name, role, divisi, mesin, is_active)
select
  u.id,
  u.email,
  t.full_name,
  t.role,
  t.divisi,
  t.mesin,
  true
from auth.users u
join akun_target t on lower(u.email) = lower(t.email)
on conflict (id) do update set
  email = excluded.email,
  full_name = excluded.full_name,
  role = excluded.role,
  divisi = excluded.divisi,
  mesin = excluded.mesin,
  is_active = true,
  updated_at = now();

-- 3. CEK HASIL PENDAFTARAN PERAN
select role, full_name, email, divisi, mesin, is_active
from public.user_profiles
order by case role
  when 'master' then 1
  when 'ppic' then 2
  when 'produksi' then 3
  when 'finishing' then 4
  when 'qc' then 5
  when 'gudang' then 6
  when 'sales' then 7
  when 'tv' then 8
  else 9
end;
