-- ============================================================================
-- PT Berlian Artha Label — Skema Database & Keamanan RLS (v7 Production)
-- Jalankan file ini PERTAMA di Supabase SQL Editor.
-- ============================================================================

-- 1. TABEL PROFIL USER & PERAN TERKUNCI
create table if not exists public.user_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null,
  role text not null check (role in ('master','ppic','produksi','finishing','qc','gudang','sales','tv')),
  divisi text not null default '',
  mesin text not null default '',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. TABEL JOB ORDERS (INTI PRODUKSI)
create table if not exists public.job_orders (
  job_order_no text primary key,
  flight_no text not null default '',
  po_customer text not null default '',
  customer_name text not null default '',
  item_code text not null default '',
  item_name text not null default '',
  spec text not null default '',
  items jsonb not null default '[]'::jsonb,
  qty_so integer not null default 0,
  qty_bom integer not null default 0,
  qty_produksi integer not null default 0,
  jo_date text,
  delivery_date text,
  penting boolean not null default false,
  manual_priority text not null default '',
  manual_priority_reason text not null default '',
  area text not null default 'Flexo',
  mesin text not null default 'Flexo 1',
  factory_ecount text not null default '',
  progress_ecount text not null default 'In Process PPIC',
  readiness text not null default 'BELUM_DICEK',
  hold_reason text not null default '',
  hold_note text not null default '',
  scheduled_today boolean not null default false,
  carry_over boolean not null default false,
  gudang_diterima boolean not null default false,
  terkirim boolean not null default false,
  qty_baik_akhir integer not null default 0,
  qty_reject_akhir integer not null default 0,
  flag_qty_anomali boolean not null default false,
  steps jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_job_orders_flight on public.job_orders(flight_no);
create index if not exists idx_job_orders_deliv on public.job_orders(delivery_date);
create index if not exists idx_job_orders_terkirim on public.job_orders(terkirim);

-- 3. TABEL MESIN & KAPASITAS SHIFT
create table if not exists public.machines (
  id text primary key,
  area text not null default 'Lainnya',
  cap_shift integer not null default 30000,
  std_op integer not null default 1,
  hadir_op integer not null default 1,
  updated_at timestamptz not null default now()
);

-- 4. TABEL AUDIT LOG PERMANEN (APPEND-ONLY)
create table if not exists public.activity_logs (
  id bigserial primary key,
  ts_text text not null default '',
  user_name text not null default '',
  divisi text not null default '',
  jo_no text not null default '-',
  aksi text not null default '',
  detail text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_activity_logs_jo on public.activity_logs(jo_no);
create index if not exists idx_activity_logs_created on public.activity_logs(created_at desc);

-- 5. TABEL PENGATURAN APLIKASI
create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- ============================================================================
-- FUNGSI HELPER PERAN USER AKTIF (SECURITY DEFINER)
-- ============================================================================
create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role
  from public.user_profiles
  where id = auth.uid()
    and is_active = true
  limit 1;
$$;

-- ============================================================================
-- AKTIFKAN ROW LEVEL SECURITY (RLS)
-- ============================================================================
alter table public.user_profiles enable row level security;
alter table public.job_orders enable row level security;
alter table public.machines enable row level security;
alter table public.activity_logs enable row level security;
alter table public.app_settings enable row level security;

-- Bersihkan policy lama jika script dijalankan ulang
drop policy if exists "profiles_read_own_or_master" on public.user_profiles;
drop policy if exists "profiles_master_manage" on public.user_profiles;
drop policy if exists "jo_select_auth" on public.job_orders;
drop policy if exists "jo_insert_master_ppic" on public.job_orders;
drop policy if exists "jo_update_ops" on public.job_orders;
drop policy if exists "jo_delete_master_only" on public.job_orders;
drop policy if exists "machines_select_auth" on public.machines;
drop policy if exists "machines_write_ops" on public.machines;
drop policy if exists "logs_select_auth" on public.activity_logs;
drop policy if exists "logs_insert_ops" on public.activity_logs;
drop policy if exists "settings_select_auth" on public.app_settings;
drop policy if exists "settings_write_master_ppic" on public.app_settings;

-- Policy user_profiles
create policy "profiles_read_own_or_master" on public.user_profiles
  for select to authenticated
  using (id = auth.uid() or public.current_user_role() = 'master');

create policy "profiles_master_manage" on public.user_profiles
  for all to authenticated
  using (public.current_user_role() = 'master')
  with check (public.current_user_role() = 'master');

-- Policy job_orders
create policy "jo_select_auth" on public.job_orders
  for select to authenticated
  using (public.current_user_role() is not null);

create policy "jo_insert_master_ppic" on public.job_orders
  for insert to authenticated
  with check (public.current_user_role() in ('master', 'ppic'));

create policy "jo_update_ops" on public.job_orders
  for update to authenticated
  using (public.current_user_role() in ('master', 'ppic', 'produksi', 'finishing', 'qc', 'gudang'))
  with check (public.current_user_role() in ('master', 'ppic', 'produksi', 'finishing', 'qc', 'gudang'));

create policy "jo_delete_master_only" on public.job_orders
  for delete to authenticated
  using (public.current_user_role() = 'master');

-- Policy machines
create policy "machines_select_auth" on public.machines
  for select to authenticated
  using (public.current_user_role() is not null);

create policy "machines_write_ops" on public.machines
  for all to authenticated
  using (public.current_user_role() in ('master', 'ppic', 'produksi'))
  with check (public.current_user_role() in ('master', 'ppic', 'produksi'));

-- Policy activity_logs (permanen: hanya SELECT & INSERT, dilarang UPDATE/DELETE)
create policy "logs_select_auth" on public.activity_logs
  for select to authenticated
  using (public.current_user_role() is not null);

create policy "logs_insert_ops" on public.activity_logs
  for insert to authenticated
  with check (public.current_user_role() in ('master', 'ppic', 'produksi', 'finishing', 'qc', 'gudang'));

-- Policy app_settings
create policy "settings_select_auth" on public.app_settings
  for select to authenticated
  using (public.current_user_role() is not null);

create policy "settings_write_master_ppic" on public.app_settings
  for all to authenticated
  using (public.current_user_role() in ('master', 'ppic'))
  with check (public.current_user_role() in ('master', 'ppic'));

-- ============================================================================
-- AKTIFKAN REALTIME PUBLICATION
-- ============================================================================
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'job_orders') then
    alter publication supabase_realtime add table public.job_orders;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'machines') then
    alter publication supabase_realtime add table public.machines;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'activity_logs') then
    alter publication supabase_realtime add table public.activity_logs;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'app_settings') then
    alter publication supabase_realtime add table public.app_settings;
  end if;
end $$;

-- ============================================================================
-- DATA MASTER MESIN & PENGATURAN STANDAR PT BAL
-- ============================================================================
insert into public.machines (id, area, cap_shift, std_op, hadir_op) values
  ('Flexo 1', 'Flexo', 48000, 4, 4),
  ('Flexo 2', 'Flexo', 48000, 4, 4),
  ('MC.03 Woven', 'Woven', 35000, 2, 2),
  ('MC.10 Woven', 'Woven', 35000, 2, 2),
  ('Screen 1', 'Screen', 25000, 3, 3),
  ('DTF 1', 'DTF', 15000, 2, 2),
  ('00 (Belum Ada Mesin)', 'Lainnya', 30000, 1, 1)
on conflict (id) do nothing;

insert into public.app_settings (key, value) values
  ('priorityDays', '{"days": 7}'::jsonb)
on conflict (key) do nothing;

alter table public.job_orders
  add column if not exists spec_route text not null default '',
  add column if not exists size_spec text not null default '',
  add column if not exists item_group text not null default '';