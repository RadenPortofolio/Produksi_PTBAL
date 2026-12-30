-- ============================================================================
-- PT Berlian Artha Label — Index Performa JO Aktif & Arsip Berhalaman (v7.2)
-- Jalankan file ini di Supabase SQL Editor.
-- ============================================================================

-- Percepat penarikan JO aktif (terkirim = false) urut tanggal kirim
create index if not exists idx_job_orders_aktif_deliv
  on public.job_orders (terkirim, delivery_date asc, job_order_no asc);

-- Percepat penarikan JO arsip (terkirim = true) urut terbaru diubah
create index if not exists idx_job_orders_arsip_updated
  on public.job_orders (terkirim, updated_at desc);

-- Percepat filter area pada arsip
create index if not exists idx_job_orders_arsip_area
  on public.job_orders (terkirim, area, updated_at desc);