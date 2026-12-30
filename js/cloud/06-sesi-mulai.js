'use strict';

  async function bootstrapSession(session) {
    if (!session || !session.user) {
      online = false;
      userProfile = null;
      ensureAuthOverlay();
      return;
    }
    try {
      const prof = await fetchUserProfile(session.user);
      userProfile = prof;
      online = true;
      removeAuthOverlay();
      if (ctx.applyUserProfile) ctx.applyUserProfile(prof);
      await replayOutbox();
      await pullAllFromCloud(true);
      subscribeRealtime();
    } catch (err) {
      console.error('[PTBAL_CLOUD] profile err:', err);
      await sb.auth.signOut();
      ensureAuthOverlay(err.message || 'Gagal memuat profil peran akun.');
    }
  }

  async function loadConfig() {
    if (window.__PTBAL_CONFIG__ && window.__PTBAL_CONFIG__.url && window.__PTBAL_CONFIG__.anonKey) {
      return window.__PTBAL_CONFIG__;
    }
    try {
      const res = await fetch('/api/config', { cache: 'no-store' });
      if (!res.ok) return null;
      const cfg = await res.json();
      if (cfg && cfg.url && cfg.anonKey) return cfg;
    } catch (e) {}
    return null;
  }

  async function init(options) {
    ctx = options || {};
    if (!window.supabase || !window.supabase.createClient) {
      console.warn('[PTBAL_CLOUD] Library Supabase JS belum dimuat — mode offline.');
      return;
    }
    const cfg = await loadConfig();
    if (!cfg) {
      console.info('[PTBAL_CLOUD] Variabel SUPABASE belum diatur — berjalan di Mode Lokal.');
      return;
    }
    sb = window.supabase.createClient(cfg.url, cfg.anonKey, {
      auth: { persistSession: true, autoRefreshToken: true }
    });

    sb.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        online = false;
        userProfile = null;
        hydrated = false;
        syncPending = false;
        clearTimeout(syncTimer);
        if (realtimeChannel) { try { sb.removeChannel(realtimeChannel); } catch (e) {} }
        ensureAuthOverlay();
      }
    });

    // HP yang habis tidur / offline tidak menerima event lama, jadi muat ulang
    document.addEventListener('visibilitychange', () => { if (!document.hidden && online) scheduleReload(); });
    window.addEventListener('online', () => { if (online) scheduleReload(); });

    window.addEventListener('beforeunload', e => { if (syncPending || isSyncing) { e.preventDefault(); e.returnValue = ''; } });

    const { data } = await sb.auth.getSession();
    await bootstrapSession(data ? data.session : null);
  }
