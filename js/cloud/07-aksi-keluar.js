'use strict';

  function queuePush(state) {
    pushChain = pushChain.then(() => pushDiff(state)).catch(e => console.error('[PTBAL_CLOUD] push err:', e));
  }

  function scheduleSync(state) {
    if (!online || !sb) return;
    clearTimeout(syncTimer);
    syncPending = true;
    syncTimer = setTimeout(() => queuePush(state), 400);
  }

  async function pushLog(logItem) {
    if (!online || !sb || !logItem) return;
    if (userProfile && READONLY_ROLES.includes(userProfile.role)) return;
    writeQ(LOGQ, readQ(LOGQ, []).concat({ k: Date.now() + '-' + Math.random(), row: {
      ts_text: logItem.ts || '', user_name: logItem.user || '', divisi: logItem.divisi || '',
      jo_no: logItem.jo || '-', aksi: logItem.aksi || '', detail: logItem.detail || '' } }));
    scheduleSync(ctx.getState());
  }

  async function deleteJob(jobOrderNo) {
    if (!online || !sb || !userProfile || userProfile.role !== 'master') return false;
    isSyncing = true;
    try {
      const { data, error } = await sb.from('job_orders').delete().eq('job_order_no', jobOrderNo).select('job_order_no');
      if (error) {
        console.error('[PTBAL_CLOUD] deleteJob err:', error);
        if (ctx.showToast) ctx.showToast('Gagal hapus JO di cloud: ' + error.message);
        return false;
      }
      if (!data.length) { if (ctx.showToast) ctx.showToast('JO tidak terhapus di cloud.'); return false; }
      lastJobSnapshots.delete(jobOrderNo);
      return true;
    } finally {
      setTimeout(() => { isSyncing = false; }, 350);
    }
  }

  async function signOut() {
    if (!sb) return;
    await sb.auth.signOut();
    localStorage.removeItem('ptbal_produksi_v7_prod');
    ensureAuthOverlay();
  }

  async function forceRefresh() {
    await pullAllFromCloud(false);
  }

  window.PTBAL_CLOUD = {
    init,
    isOnline: () => online,
    getProfile: () => userProfile,
    scheduleSync,
    pushLog,
    deleteJob,
    signOut,
    forceRefresh
  };
