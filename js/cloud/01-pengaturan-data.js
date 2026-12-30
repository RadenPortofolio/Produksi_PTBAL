/**
 * PT Berlian Artha Label — Supabase Cloud & Realtime Bridge (v7-prod)
 * - Autentikasi akun riil Supabase Auth (1 user = 1 peran terkunci dari user_profiles)
 * - Sinkronisasi aman RLS:
 *     * master / ppic -> upsert job_orders, machines, app_settings
 *     * produksi / finishing / qc / gudang -> .update() khusus kolom progres (lolos RLS tanpa hak INSERT)
 *     * sales / tv -> baca saja (read-only)
 * - Realtime broadcast via Postgres Changes + Notifikasi Lonceng
 */
'use strict';
  let sb = null;
  let online = false;
  let ctx = null;
  let userProfile = null;
  let syncTimer = null;
  let reloadTimer = null;
  let isSyncing = false;
  let lastJobSnapshots = new Map();
  let lastMachineSnapshots = new Map(); // id mesin -> isi terakhir yang tersimpan di cloud
  let skema05 = false;     // true bila SQL 05 (tinta & status mesin) sudah dijalankan
  let lastPriorityDays = null;
  let realtimeChannel = null;
  let hydrated = false;    // true setelah data JO cloud berhasil dimuat
  let syncPending = false;
  const OUTBOX = 'ptbal_outbox', LOGQ = 'ptbal_logq';
  const readQ = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } };
  const writeQ = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  let pushChain = Promise.resolve(); // kirim berurutan, tidak tumpang tindih
  const versions = new Map();        // updated_at server per JO
  const stable = v => JSON.stringify(v, (k, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort()) : x);
  // Perbarui objek lama di tempat, supaya dialog yang sedang terbuka tetap memegang data aktif
  const keep = (old, fresh) => {
    if (!old) return fresh;
    Object.keys(old).forEach(k => { if (!(k in fresh)) delete old[k]; });
    return Object.assign(old, fresh);
  }; // ada perubahan lokal yang belum dikirim
  const FLOOR_COLS = ['readiness','hold_reason','hold_note','scheduled_today','gudang_diterima','terkirim','qty_baik_akhir','qty_reject_akhir','steps'];
  const PRODUKSI_COLS = ['mesin','area','manual_priority','manual_priority_reason'];

  const FLOOR_ROLES = ['produksi', 'finishing', 'qc', 'gudang'];
  const WRITE_JO_ROLES = ['master', 'ppic'];
  const READONLY_ROLES = ['sales', 'tv'];

  function escHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function mapDbToJo(r) {
    return {
      job_order_no: r.job_order_no,
      flight_no: r.flight_no || '',
      po_customer: r.po_customer || '',
      customer_name: r.customer_name || '',
      item_code: r.item_code || '',
      item_name: r.item_name || '',
      spec: r.spec || '',
      spec_route: r.spec_route || '',
      size_spec: r.size_spec || '',
      item_group: r.item_group || '',
      items: Array.isArray(r.items) ? r.items : [],
      qty_so: Number(r.qty_so) || 0,
      qty_bom: Number(r.qty_bom) || 0,
      qty_produksi: Number(r.qty_produksi) || 0,
      jo_date: r.jo_date || '',
      delivery_date: r.delivery_date || '',
      penting: !!r.penting,
      manualPriority: r.manual_priority || '',
      manualPriorityReason: r.manual_priority_reason || '',
      area: r.area || 'Flexo',
      mesin: r.mesin || 'Flexo 1',
      factory_ecount: r.factory_ecount || '',
      progress_ecount: r.progress_ecount || 'In Process PPIC',
      readiness: r.readiness || 'BELUM_DICEK',
      hold_reason: r.hold_reason || '',
      hold_note: r.hold_note || '',
      scheduled_today: !!r.scheduled_today,
      carry_over: !!r.carry_over,
      gudang_diterima: !!r.gudang_diterima,
      terkirim: !!r.terkirim,
      qty_baik_akhir: Number(r.qty_baik_akhir) || 0,
      qty_reject_akhir: Number(r.qty_reject_akhir) || 0,
      flag_qty_anomali: !!r.flag_qty_anomali,
      tinta: r.tinta || '',
      steps: Array.isArray(r.steps) ? r.steps : []
    };
  }

  function mapJoToDb(j) {
    return {
      job_order_no: j.job_order_no,
      flight_no: j.flight_no || '',
      po_customer: j.po_customer || '',
      customer_name: j.customer_name || '',
      item_code: j.item_code || '',
      item_name: j.item_name || '',
      spec: j.spec || '',
      spec_route: j.spec_route || '',
      size_spec: j.size_spec || '',
      item_group: j.item_group || '',
      items: Array.isArray(j.items) ? j.items : [],
      qty_so: Number(j.qty_so) || 0,
      qty_bom: Number(j.qty_bom) || 0,
      qty_produksi: Number(j.qty_produksi) || 0,
      jo_date: j.jo_date || null,
      delivery_date: j.delivery_date || null,
      penting: !!j.penting,
      manual_priority: j.manualPriority || '',
      manual_priority_reason: j.manualPriorityReason || '',
      area: j.area || 'Flexo',
      mesin: j.mesin || 'Flexo 1',
      factory_ecount: j.factory_ecount || '',
      progress_ecount: j.progress_ecount || 'In Process PPIC',
      readiness: j.readiness || 'BELUM_DICEK',
      hold_reason: j.hold_reason || '',
      hold_note: j.hold_note || '',
      scheduled_today: !!j.scheduled_today,
      carry_over: !!j.carry_over,
      gudang_diterima: !!j.gudang_diterima,
      terkirim: !!j.terkirim,
      qty_baik_akhir: Number(j.qty_baik_akhir) || 0,
      qty_reject_akhir: Number(j.qty_reject_akhir) || 0,
      flag_qty_anomali: !!j.flag_qty_anomali,
      ...(skema05 ? { tinta: j.tinta || '' } : {}),
      steps: Array.isArray(j.steps) ? j.steps : [],
      updated_at: new Date().toISOString()
    };
  }

  function mapDbToMachine(m) {
    return {
      id: m.id,
      area: m.area || 'Lainnya',
      capShift: Number(m.cap_shift) || 30000,
      stdOp: Number(m.std_op) || 1,
      hadirOp: Number(m.hadir_op ?? 1),
      tinta: m.tinta || '',
      status: m.status || 'AKTIF',
      kendala: m.kendala || '',
      kendalaOleh: m.kendala_oleh || '',
      kendalaWaktu: m.kendala_waktu || ''
    };
  }

  function mapMachineToDb(m) {
    return {
      id: m.id,
      area: m.area || 'Lainnya',
      cap_shift: Number(m.capShift) || 30000,
      std_op: Number(m.stdOp) || 1,
      hadir_op: Number(m.hadirOp ?? 1),
      ...(skema05 ? {
        tinta: m.tinta || '', status: m.status || 'AKTIF', kendala: m.kendala || '',
        kendala_oleh: m.kendalaOleh || '', kendala_waktu: m.kendalaWaktu || ''
      } : {}),
      updated_at: new Date().toISOString()
    };
  }

  function snapshotState(state) {
    lastJobSnapshots = new Map();
    (state.jos || []).forEach(j => {
      const dbObj = mapJoToDb(j);
      delete dbObj.updated_at;
      lastJobSnapshots.set(j.job_order_no, JSON.stringify(dbObj));
    });
    lastMachineSnapshots = new Map((state.machines || []).map(m => { const d = mapMachineToDb(m); delete d.updated_at; return [m.id, d]; }));
    lastPriorityDays = Number(state.priorityDays) || 7;
  }
