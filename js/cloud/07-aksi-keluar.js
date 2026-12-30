'use strict';

  function queuePush(state) {
    pushChain = pushChain
      .then(() => pushDiff(state))
      .catch(e => console.error('[PTBAL_CLOUD] push err:', e));
  }

  function scheduleSync() {
    if (!online || !sb) return;
    clearTimeout(syncTimer);
    syncPending = true;
    syncTimer = setTimeout(() => {
      const latest = (ctx && typeof ctx.getState === 'function') ? ctx.getState() : null;
      queuePush(latest);
    }, 400);
  }

  async function pushLog(logItem) {
    if (!online || !sb || !logItem) return;
    if (userProfile && READONLY_ROLES.includes(userProfile.role)) return;
    writeQ(LOGQ, readQ(LOGQ, []).concat({ k: Date.now() + '-' + Math.random(), row: {
      ts_text: logItem.ts || '', user_name: logItem.user || '', divisi: logItem.divisi || '',
      jo_no: logItem.jo || '-', aksi: logItem.aksi || '', detail: logItem.detail || '' } }));
    scheduleSync();
  }

  async function deleteJob(jobOrderNo) {
    if (!online || !sb || !userProfile || userProfile.role !== 'master') return false;
    beginCloudSync();
    try {
      const { data, error } = await sb.from('job_orders').delete().eq('job_order_no', jobOrderNo).select('job_order_no');
      if (error) {
        console.error('[PTBAL_CLOUD] deleteJob err:', error);
        if (ctx.showToast) ctx.showToast('Gagal hapus JO di cloud: ' + error.message);
        return false;
      }
      if (!data.length) { if (ctx.showToast) ctx.showToast('JO tidak terhapus di cloud.'); return false; }
      lastJobSnapshots.delete(jobOrderNo);
      versions.delete(jobOrderNo);
      return true;
    } finally {
      endCloudSync();
    }
  }

  async function signOut() {
    if (!sb) return;
    resetCloudMemory();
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
    punyaTinta: () => skema05,
    getProfile: () => userProfile,
    scheduleSync,
    pushLog,
    deleteJob,
    signOut,
    forceRefresh
  };

  window.PTBAL_CLOUD = {
    init,
    isOnline: () => online,
    punyaTinta: () => skema05,
    getProfile: () => userProfile,
    scheduleSync,
    pushLog,
    deleteJob,
    signOut,
    forceRefresh,
    fetchArchivePage,
    fetchAllJobsForExport,
    getArchiveRecentDays: () => ARCHIVE_RECENT_DAYS
  };