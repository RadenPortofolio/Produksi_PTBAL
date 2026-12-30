'use strict';

  // Pengaman kunci sinkronisasi berbasis penghitung (agar 2 proses simpan tidak saling mematikan status isSyncing)
  let ptbalSyncActiveCount = 0;
  let ptbalSyncReleaseTimer = null;

  function beginCloudSync() {
    clearTimeout(ptbalSyncReleaseTimer);
    ptbalSyncActiveCount++;
    isSyncing = true;
  }

  function endCloudSync() {
    ptbalSyncActiveCount = Math.max(0, ptbalSyncActiveCount - 1);
    if (ptbalSyncActiveCount === 0) {
      clearTimeout(ptbalSyncReleaseTimer);
      ptbalSyncReleaseTimer = setTimeout(() => {
        if (ptbalSyncActiveCount === 0) isSyncing = false;
      }, 350);
    }
  }

  function resetCloudMemory() {
    clearTimeout(syncTimer);
    clearTimeout(reloadTimer);
    clearTimeout(ptbalSyncReleaseTimer);
    ptbalSyncActiveCount = 0;
    isSyncing = false;
    syncPending = false;
    hydrated = false;
    lastJobSnapshots.clear();
    versions.clear();
    lastMachineSnapshots.clear();
    lastPriorityDays = null;
  }

  async function pushDiff(stateArg) {
    syncPending = false;
    if (!sb || !online || !userProfile || !hydrated) return;
    const role = userProfile.role;
    if (READONLY_ROLES.includes(role)) return;

    // Selalu ambil state paling baru dari aplikasi (mencegah kirim data basi setelah Undo / refresh)
    const state = (ctx && typeof ctx.getState === 'function') ? ctx.getState() : stateArg;
    if (!state) return;

    beginCloudSync();
    try {
      const changedJobs = [];
      for (const j of (state.jos || [])) {
        const dbObj = mapJoToDb(j);
        const cmpObj = { ...dbObj };
        delete cmpObj.updated_at;
        const serialized = JSON.stringify(cmpObj);
        if (lastJobSnapshots.get(j.job_order_no) !== serialized) {
          changedJobs.push({ raw: j, dbObj });
        }
      }

      const fail = (msg, error) => {
        console.error('[PTBAL_CLOUD]', msg);
        if (ctx.showToast) ctx.showToast('BELUM TERSIMPAN: ' + msg);
        if (error && !error.code) { // gangguan jaringan: coba lagi, jangan ditimpa refresh
          syncPending = true;
          clearTimeout(syncTimer);
          syncTimer = setTimeout(() => queuePush(ctx.getState()), 5000);
        }
      };
      const saved = (d) => { const c = { ...d }; delete c.updated_at; lastJobSnapshots.set(d.job_order_no, JSON.stringify(c)); };
      const canInsert = WRITE_JO_ROLES.includes(role);
      const allowed = canInsert ? null : (role === 'produksi' ? FLOOR_COLS.concat(PRODUKSI_COLS) : FLOOR_COLS);
      const rejected = new Set(), waiting = new Set();
      const box = readQ(OUTBOX, {});
      const jobs = [];
      for (const { dbObj } of changedJobs) {
        const no = dbObj.job_order_no;
        const prev = JSON.parse(lastJobSnapshots.get(no) || 'null');
        if (!prev && !canInsert) continue;
        let patch = dbObj, keys = [];
        if (prev) { // semua peran: kirim hanya kolom yang benar-benar berubah
          keys = Object.keys(dbObj).filter(k => k !== 'updated_at' && (!allowed || allowed.includes(k)) && stable(prev[k]) !== stable(dbObj[k]));
          if (!keys.length) continue;
          patch = { updated_at: dbObj.updated_at };
          keys.forEach(k => { patch[k] = dbObj[k]; });
        }
        box[no] = { uid: userProfile.id, patch, ver: versions.get(no), isNew: !prev };
        jobs.push({ no, dbObj, strict: keys.includes('steps') });
      }
      writeQ(OUTBOX, box); // disimpan dulu, supaya tidak hilang kalau tab ditutup
      for (let i = 0; i < jobs.length; i += 10) {
        await Promise.all(jobs.slice(i, i + 10).map(async ({ no, dbObj, strict }) => {
          const e = box[no];
          let q = e.isNew ? sb.from('job_orders').upsert(e.patch, { onConflict: 'job_order_no' })
            : sb.from('job_orders').update(e.patch).eq('job_order_no', no);
          if (strict && e.ver) q = q.eq('updated_at', e.ver);
          const { data, error } = await q.select('job_order_no,updated_at');
          if (error && !error.code) { waiting.add(no); return fail(error.message, error); }
          delete box[no];
          if (error || !data.length) {
            rejected.add(no);
            fail(error ? error.message : no + ' sudah diubah/dihapus di perangkat lain. Cek lagi lalu ulangi.');
            scheduleReload();
          } else { saved(dbObj); versions.set(no, data[0].updated_at); }
        }));
      }
      writeQ(OUTBOX, box);
      await flushLogs(rejected, waiting); // log hanya untuk yang berhasil

      // Mesin: kirim hanya baris & kolom yang berubah, supaya data lama di HP TL
      // tidak menimpa pengaturan yang baru disimpan PPIC
      if (['master', 'ppic', 'produksi', 'finishing'].includes(role)) {
        for (const m of (state.machines || [])) {
          const row = mapMachineToDb(m), lama = lastMachineSnapshots.get(m.id);
          const cols = Object.keys(row).filter(k => k !== 'updated_at' && (!lama || lama[k] !== row[k]));
          if (!cols.length) continue;
          const patch = { updated_at: row.updated_at };
          cols.forEach(k => { patch[k] = row[k]; });
          const { data, error } = lama
            ? await sb.from('machines').update(patch).eq('id', m.id).select('id')
            : await sb.from('machines').upsert(row, { onConflict: 'id' }).select('id');
          if (error || !data.length) {
            fail(error ? error.message : `Akun ini tidak boleh mengubah ${m.id}.`, error);
            if (!error || error.code) scheduleReload();
          } else { const d = { ...row }; delete d.updated_at; lastMachineSnapshots.set(m.id, d); }
        }
      }

      // Settings sync (master, ppic)
      if (WRITE_JO_ROLES.includes(role)) {
        const pd = Number(state.priorityDays) || 7;
        if (pd !== lastPriorityDays) {
          const { error } = await sb.from('app_settings').upsert(
            { key: 'priorityDays', value: { days: pd }, updated_at: new Date().toISOString() },
            { onConflict: 'key' }
          );
          if (error) fail(error.message); else lastPriorityDays = pd;
        }
      }
    } finally {
      endCloudSync();
    }
  }

  // Kirim ulang perubahan yang tertinggal dari sesi sebelumnya
  async function replayOutbox() {
    const box = readQ(OUTBOX, {}), rejected = new Set();
    for (const [no, e] of Object.entries(box)) {
      if (e.uid !== userProfile.id) continue;
      const t = sb.from('job_orders');
      const { data, error } = await (e.isNew
        ? t.upsert(e.patch, { onConflict: 'job_order_no', ignoreDuplicates: true }).select('job_order_no')
        : t.update(e.patch).eq('job_order_no', no).eq('updated_at', e.ver).select('job_order_no'));
      if (error && !error.code) return;
      let ok = !error && (e.isNew || data.length > 0);
      if (!ok && !error) {
        const cur = await sb.from('job_orders').select('updated_at').eq('job_order_no', no).maybeSingle();
        ok = !!cur.data && Date.parse(cur.data.updated_at) === Date.parse(e.patch.updated_at); // sudah masuk
      }
      if (!ok) { rejected.add(no); if (ctx.showToast) ctx.showToast('Perubahan lama ' + no + ' ditolak, cek lagi JO-nya.'); }
      delete box[no];
      writeQ(OUTBOX, box);
    }
    await flushLogs(rejected, new Set(Object.keys(box)));
  }

  async function flushLogs(rejected, waiting) {
    const q = readQ(LOGQ, []);
    const send = q.filter(x => !rejected.has(x.row.jo_no) && !waiting.has(x.row.jo_no));
    let done = q.filter(x => rejected.has(x.row.jo_no));
    if (send.length) {
      const { error } = await sb.from('activity_logs').insert(send.map(x => x.row));
      if (error) console.error('[PTBAL_CLOUD] log err:', error);
      if (!error || error.code) done = done.concat(send);
    }
    const ids = new Set(done.map(x => x.k));
    writeQ(LOGQ, readQ(LOGQ, []).filter(x => !ids.has(x.k)));
  }