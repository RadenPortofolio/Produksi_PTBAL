-- Jalankan setelah 01 & 02. Server menolak peran lantai pabrik mengubah kolom di luar haknya.
create or replace function public.guard_floor_update() returns trigger
language plpgsql set search_path = public as $$
declare
  r text := public.current_user_role();
  ok text[] := array['readiness','hold_reason','hold_note','scheduled_today','gudang_diterima',
    'terkirim','qty_baik_akhir','qty_reject_akhir','steps','updated_at'];
begin
  if r in ('produksi','finishing','qc','gudang') then
    if r = 'produksi' then ok := ok || array['mesin','area','manual_priority','manual_priority_reason']; end if;
    if (to_jsonb(new) - ok) is distinct from (to_jsonb(old) - ok) then
      raise exception 'Peran % tidak boleh mengubah kolom tersebut', r;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_floor_update on public.job_orders;
create trigger trg_guard_floor_update before update on public.job_orders
  for each row execute function public.guard_floor_update();
