-- ============================================================================
-- 05. TINTA & STATUS MESIN, TINTA JO, LAPORAN KENDALA MESIN
-- Jalankan SEKALI di Supabase > SQL Editor, SEBELUM deploy kode baru.
-- Aman dijalankan ulang. Tidak menghapus atau mengubah data yang sudah ada.
-- ============================================================================
begin;

alter table public.machines
  add column if not exists tinta text not null default '',
  add column if not exists status text not null default 'AKTIF',
  add column if not exists kendala text not null default '',
  add column if not exists kendala_oleh text not null default '',
  add column if not exists kendala_waktu text not null default '';

alter table public.machines drop constraint if exists machines_status_check;
alter table public.machines add constraint machines_status_check
  check (status in ('AKTIF', 'STANDBY', 'PERBAIKAN', 'KENDALA'));

alter table public.job_orders add column if not exists tinta text not null default '';

-- Mesin yang ada di papan tetapi belum ada di database
insert into public.machines (id, area, cap_shift, std_op, hadir_op)
select 'Flexo ' || n, 'Flexo', 48000, 4, 4 from generate_series(1, 10) n
union all select 'Screen ' || n, 'Screen', 25000, 3, 3 from generate_series(1, 6) n
union all select 'Ultra Sonic ' || n, 'Ultra Sonic', 30000, 1, 1 from generate_series(1, 2) n
union all select t, 'Hot Cut & Fold', 30000, 1, 1 from unnest(array['Hot cut', 'End fold', 'Centre fold', 'Mitre fold']) t
on conflict (id) do nothing;

-- TL Finishing boleh melaporkan kendala mesin (tidak bisa menambah / menghapus mesin)
drop policy if exists "machines_lapor_finishing" on public.machines;
create policy "machines_lapor_finishing" on public.machines
  for update to authenticated
  using (public.current_user_role() = 'finishing')
  with check (public.current_user_role() = 'finishing');

-- TL hanya bisa MELAPORKAN kendala. Mengaktifkan mesin & ganti tinta: PPIC / Master.
create or replace function public.guard_machine_update() returns trigger
language plpgsql set search_path = public as $$
declare
  r text := public.current_user_role();
  lapor text[] := array['status', 'kendala', 'kendala_oleh', 'kendala_waktu', 'updated_at'];
begin
  if r in ('produksi', 'finishing') then
    if (to_jsonb(new) - lapor) is distinct from (to_jsonb(old) - lapor) or new.status <> 'KENDALA' then
      raise exception 'Peran % hanya boleh melaporkan kendala mesin', r;
    end if;
    if r = 'finishing' and old.area not in ('Hot Cut & Fold', 'Ultra Sonic') then
      raise exception 'TL Finishing hanya boleh melaporkan mesin finishing';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_machine_update on public.machines;
create trigger trg_guard_machine_update before update on public.machines
  for each row execute function public.guard_machine_update();

commit;
