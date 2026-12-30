'use strict';

  function subscribeRealtime() {
    if (realtimeChannel) {
      try { sb.removeChannel(realtimeChannel); } catch (e) {}
    }
    realtimeChannel = sb
      .channel('ptbal-produksi-v7-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'job_orders' }, (payload) => {
        const rec = payload.new || payload.old || {};
        const joNo = rec.job_order_no || '';
        const fl = rec.flight_no || joNo;
        let title = 'Update JO Realtime';
        let body = `${fl} (${joNo}) diperbarui.`;
        if (payload.eventType === 'INSERT') {
          title = 'JO Baru Masuk';
          body = `${fl} · ${rec.customer_name || ''} (${rec.qty_produksi || 0} pcs) ditambahkan.`;
        } else if (payload.eventType === 'DELETE') {
          title = 'JO Dihapus';
          body = `JO ${joNo} dihapus oleh Master.`;
        } else if (rec.terkirim) {
          title = 'Barang Terkirim';
          body = `${fl} (${joNo}) telah resmi dikirim ke customer.`;
        }
        if (ctx.onRealtimeEvent && !isSyncing) {
          ctx.onRealtimeEvent({ title, body, joNo, level: 'info' });
        }
        scheduleReload();
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'activity_logs' }, (payload) => {
        const l = payload.new || {};
        if (ctx.onRealtimeEvent && !isSyncing && l.aksi) {
          const isAlert = String(l.aksi).includes('BERHENTI') || String(l.aksi).includes('TAHAN') || String(l.aksi).includes('DITOLAK');
          if (isAlert) {
            ctx.onRealtimeEvent({
              title: `⚠ ${l.aksi} — ${l.divisi || ''}`,
              body: `${l.jo_no || '-'}: ${l.detail || ''} (oleh ${l.user_name || '-'})`,
              joNo: l.jo_no || '',
              level: 'err',
              toast: `⚠ ${l.aksi}: ${l.jo_no || ''} (${l.divisi || ''})`
            });
          }
        }
        scheduleReload();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'machines' }, () => scheduleReload())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'app_settings' }, () => scheduleReload())
      .subscribe();
  }

  function scheduleReload() {
    clearTimeout(reloadTimer);
    reloadTimer = setTimeout(() => {
      if (isSyncing || syncPending) scheduleReload(); else pullAllFromCloud(true);
    }, 450);
  }
