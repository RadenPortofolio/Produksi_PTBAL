'use strict';

  const ARCHIVE_RECENT_DAYS = 14;
  const ARCHIVE_RECENT_LIMIT = 200;

  async function fetchUserProfile(user) {
    const { data, error } = await sb
      .from('user_profiles')
      .select('id, email, full_name, role, divisi, mesin, is_active')
      .eq('id', user.id)
      .maybeSingle();
    if (error) throw error;
    if (!data) {
      throw new Error('Akun belum terdaftar di tabel user_profiles. Jalankan SQL 02_v7_clean_and_users.sql di Supabase.');
    }
    if (data.is_active === false) {
      throw new Error('Akun Anda dinonaktifkan oleh Master Account.');
    }
    return data;
  }

  // Tarik semua JO AKTIF (terkirim = false) + JO TERKIRIM terbaru (14 hari terakhir)
  // agar memori HP & localStorage tetap ringan walau arsip sudah ribuan baris.
  async function fetchAllJobs() {
    const activeRows = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await sb
        .from('job_orders')
        .select('*')
        .eq('terkirim', false)
        .order('delivery_date', { ascending: true })
        .order('job_order_no')
        .range(from, from + 999);
      if (error) return { data: null, error };
      activeRows.push(...data);
      if (data.length < 1000) break;
    }

    const cutoffIso = new Date(Date.now() - ARCHIVE_RECENT_DAYS * 86400000).toISOString();
    const { data: recentDone, error: doneErr } = await sb
      .from('job_orders')
      .select('*')
      .eq('terkirim', true)
      .gte('updated_at', cutoffIso)
      .order('updated_at', { ascending: false })
      .limit(ARCHIVE_RECENT_LIMIT);

    if (doneErr) {
      console.warn('[PTBAL_CLOUD] gagal muat JO terkirim terbaru:', doneErr);
    }

    const byNo = new Map();
    activeRows.forEach(r => byNo.set(r.job_order_no, r));
    (recentDone || []).forEach(r => {
      if (!byNo.has(r.job_order_no)) byNo.set(r.job_order_no, r);
    });

    return { data: Array.from(byNo.values()), error: null };
  }

  // Ambil halaman Arsip JO Terkirim langsung dari Supabase (berhalaman + cari di server)
  async function fetchArchivePage(opts = {}) {
    if (!sb || !online) return { rows: [], total: 0, error: 'Offline' };
    const page = Math.max(1, Number(opts.page) || 1);
    const pageSize = Math.min(100, Math.max(10, Number(opts.pageSize) || 25));
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;
    const area = String(opts.area || 'ALL').trim();
    const rawQ = String(opts.query || '').replace(/[,()%*]/g, ' ').trim();

    let q = sb
      .from('job_orders')
      .select('*', { count: 'exact' })
      .eq('terkirim', true);

    if (area && area !== 'ALL') {
      q = q.ilike('area', `%${area}%`);
    }
    if (rawQ) {
      q = q.or([
        `job_order_no.ilike.%${rawQ}%`,
        `flight_no.ilike.%${rawQ}%`,
        `customer_name.ilike.%${rawQ}%`,
        `item_name.ilike.%${rawQ}%`,
        `po_customer.ilike.%${rawQ}%`
      ].join(','));
    }

    const { data, count, error } = await q
      .order('updated_at', { ascending: false })
      .range(from, to);

    if (error) {
      console.error('[PTBAL_CLOUD] fetchArchivePage err:', error);
      return { rows: [], total: 0, error: error.message };
    }
    return {
      rows: (data || []).map(mapDbToJo),
      total: Number(count) || 0,
      error: null
    };
  }

  // Tarik seluruh data JO dari Supabase (per 1000 baris) khusus saat Ekspor CSV / Hitung Laporan Penuh
  async function fetchAllJobsForExport(opts = {}) {
    if (!sb || !online) return { rows: [], error: 'Offline' };
    const maxRows = Math.max(1000, Number(opts.maxRows) || 20000); // batas aman pengambilan data
    const all = [];

    for (let from = 0; from < maxRows; from += 1000) {
      const { data, error } = await sb
        .from('job_orders')
        .select('*')
        .order('delivery_date', { ascending: true })
        .order('job_order_no')
        .range(from, from + 999);

      if (error) {
        console.error('[PTBAL_CLOUD] fetchAllJobsForExport err:', error);
        return { rows: [], error: error.message };
      }
      all.push(...data);
      if (data.length < 1000) break;
    }

    return {
      rows: all.map(mapDbToJo),
      error: null
    };
  }

  function mergeJobs(cur, rows) {
    const byNo = new Map((cur.jos || []).map(j => [j.job_order_no, j]));
    const changedByOthers = rows.some(r => {
      const snap = lastJobSnapshots.get(r.job_order_no);
      const d = mapJoToDb(mapDbToJo(r)); delete d.updated_at;
      return snap && stable(JSON.parse(snap)) !== stable(d);
    });
    if (changedByOthers && ctx.clearUndo) ctx.clearUndo();
    versions.clear();
    return rows.map(r => {
      versions.set(r.job_order_no, r.updated_at);
      const fresh = mapDbToJo(r);
      const old = byNo.get(r.job_order_no);
      if (old && Array.isArray(old.steps)) fresh.steps = fresh.steps.map((s, i) => keep(old.steps[i], s));
      return keep(old, fresh);
    });
  }

  async function pullAllFromCloud(silent = false) {
    if (!sb || !online) return;
    const [joRes, mcRes, logRes, setRes] = await Promise.all([
      fetchAllJobs(),
      sb.from('machines').select('*').order('id', { ascending: true }),
      sb.from('activity_logs').select('*').order('id', { ascending: false }).limit(200),
      sb.from('app_settings').select('*')
    ]);

    if (joRes.error) console.error('[PTBAL_CLOUD] job_orders read err:', joRes.error);
    if (mcRes.error) console.error('[PTBAL_CLOUD] machines read err:', mcRes.error);
    if (logRes.error) console.error('[PTBAL_CLOUD] logs read err:', logRes.error);

    if (joRes.error) { if (ctx.showToast) ctx.showToast('Gagal memuat data cloud. Tekan refresh.'); return; }
    if (syncPending || isSyncing) return scheduleReload(); // jangan timpa perubahan lokal
    // Kolom tinta & status mesin baru ada setelah database/05 dijalankan
    if (Array.isArray(mcRes.data) && mcRes.data.length) skema05 = 'tinta' in mcRes.data[0];
    const cur = ctx.getState();
    const next = {
      ...cur,
      jos: mergeJobs(cur, joRes.data),
      logs: Array.isArray(logRes.data) ? logRes.data.map(l => ({
        ts: l.ts_text || '',
        user: l.user_name || '',
        divisi: l.divisi || '',
        jo: l.jo_no || '-',
        aksi: l.aksi || '',
        detail: l.detail || ''
      })) : cur.logs
    };
    if (Array.isArray(mcRes.data) && mcRes.data.length > 0) {
      next.machines = mcRes.data.map(mapDbToMachine);
    }
    if (Array.isArray(setRes.data)) {
      const prSetting = setRes.data.find(x => x.key === 'priorityDays');
      if (prSetting && prSetting.value != null) {
        const val = typeof prSetting.value === 'object' ? prSetting.value.days : Number(prSetting.value);
        if (val > 0) next.priorityDays = val;
      }
    }

    ctx.setState(next);
    snapshotState(next);
    hydrated = true;
    ctx.render();
    if (!silent && ctx.showToast) ctx.showToast('Data cloud tersinkronisasi.');
  }