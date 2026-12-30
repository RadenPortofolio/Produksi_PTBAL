-- ============================================================================
-- PT Berlian Artha Label — Daftarkan & Petakan Peran User (v7.2 Production)
--
-- LANGKAH SEBELUM MENJALANKAN FILE INI:
-- 1. Pastikan 01_schema_ptbal.sql sudah dijalankan.
-- 2. Buka Supabase Dashboard -> Authentication -> Users -> Add User
--    dan buat akun email + password untuk masing-masing bagian
--    (centang "Auto Confirm User").
-- 3. Sesuaikan alamat email pada blok VALUES di bawah, lalu klik RUN.
-- ============================================================================

-- Pastikan pengaturan standar tetap ada
insert into public.app_settings (key, value)
values ('priorityDays', '{"days": 7}'::jsonb)
on conflict (key) do update set value = excluded.value, updated_at = now();

-- PETAKAN AKUN AUTH KE PERAN TERKUNCI (user_profiles)
-- Catatan PPIC:
--   * role tetap 'ppic' (sesuai aturan RLS database)
--   * divisi 'PPIC Admin'    -> hak akses Input JO
--   * divisi 'PPIC Material' -> hak akses Cek Kesiapan Material & Atur Antrean
with akun_target (email, full_name, role, divisi, mesin) as (
  values
    ('master@ptbal.local',        'Master Account PT BAL',     'master',    'Semua',          'Kantor Pusat'),
    ('ppic-admin@ptbal.local',    'PPIC Admin (Input JO)',     'ppic',      'PPIC Admin',     'Meja PPIC Input'),
    ('ppic-material@ptbal.local', 'PPIC Material (Kesiapan)',  'ppic',      'PPIC Material',  'Meja PPIC Material'),
    ('produksi@ptbal.local',      'Tim Produksi (Cetak)',      'produksi',  'Produksi',       'Flexo / Woven'),
    ('finishing@ptbal.local',     'Tim Finishing',             'finishing', 'Finishing',      'Centre Fold / HC'),
    ('qc@ptbal.local',            'Tim QC',                    'qc',        'QC',             'Meja QC'),
    ('gudang@ptbal.local',        'Tim Gudang',                'gudang',    'Gudang',         'Gudang Kirim'),
    ('sales@ptbal.local',         'Tim Sales / CS',            'sales',     'Sales',          'Kantor Sales'),
    ('tv@ptbal.local',            'TV Display Pabrik',         'tv',        'TV',             'Layar Papan Produksi')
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

-- CEK HASIL PENDAFTARAN PERAN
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
end, divisi;