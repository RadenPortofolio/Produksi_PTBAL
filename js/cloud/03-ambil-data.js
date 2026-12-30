'use strict';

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

  // Supabase membatasi 1000 baris per permintaan
  async function fetchAllJobs() {
    const all = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await sb.from('job_orders').select('*')
        .order('delivery_date', { ascending: true }).order('job_order_no').range(from, from + 999);
      if (error) return { data: null, error };
      all.push(...data);
      if (data.length < 1000) return { data: all, error: null };
    }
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
