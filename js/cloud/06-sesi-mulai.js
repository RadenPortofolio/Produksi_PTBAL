'use strict';

  // === Parameter yang mudah disesuaikan ===
  const PROFILE_CACHE_KEY = 'ptbal_profile_cache_v7';
  const PROFILE_RETRY_COUNT = 3;      // jumlah percobaan ulang saat sinyal putus-putus
  const PROFILE_RETRY_DELAY_MS = 900; // jeda antar percobaan (milidetik)

  let pendingSessionRetry = null;

  function saveCachedProfile(userId, prof) {
    try {
      localStorage.setItem(PROFILE_CACHE_KEY, JSON.stringify({ id: userId, profile: prof }));
    } catch (e) {}
  }

  function loadCachedProfile(userId) {
    try {
      const raw = JSON.parse(localStorage.getItem(PROFILE_CACHE_KEY) || 'null');
      if (raw && raw.id === userId && raw.profile && raw.profile.role) return raw.profile;
    } catch (e) {}
    return null;
  }

  function clearCachedProfile() {
    try { localStorage.removeItem(PROFILE_CACHE_KEY); } catch (e) {}
  }

  // Bedakan error jaringan dari error penolakan akun agar sinyal lemah tidak bikin logout
  function isNetworkError(err) {
    const msg = String((err && err.message) || err || '').toLowerCase();
    // Penolakan resmi dari fetchUserProfile bukan error jaringan
    if (msg.includes('belum terdaftar') || msg.includes('dinonaktifkan')) return false;
    // Error database/RLS dari Supabase selalu membawa properti .code
    if (err && err.code) return false;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return true;
    return (err && (err.name === 'TypeError' || err.name === 'AbortError'))
      || msg.includes('failed to fetch')
      || msg.includes('network')
      || msg.includes('timeout')
      || msg.includes('load failed');
  }

  function waitMs(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  async function fetchProfileWithRetry(user) {
    let lastErr = null;
    for (let attempt = 1; attempt <= PROFILE_RETRY_COUNT; attempt++) {
      try {
        return await fetchUserProfile(user);
      } catch (err) {
        lastErr = err;
        // Jika bukan error jaringan, langsung lempar tanpa retry
        if (!isNetworkError(err) || attempt === PROFILE_RETRY_COUNT) throw err;
        await waitMs(PROFILE_RETRY_DELAY_MS * attempt);
      }
    }
    throw lastErr;
  }

  async function bootstrapSession(session) {
    if (authRecoveryMode) {
      ensureAuthOverlay('', 'reset');
      return;
    }
    if (!session || !session.user) {
      online = false;
      userProfile = null;
      pendingSessionRetry = null;
      ensureAuthOverlay();
      return;
    }
    try {
      const prof = await fetchProfileWithRetry(session.user);
      userProfile = prof;
      online = true;
      pendingSessionRetry = null;
      saveCachedProfile(session.user.id, prof);
      removeAuthOverlay();
      if (ctx.applyUserProfile) ctx.applyUserProfile(prof);
      await replayOutbox();
      await pullAllFromCloud(true);
      subscribeRealtime();
    } catch (err) {
      console.error('[PTBAL_CLOUD] profile err:', err);

      // Saat sinyal putus-putus: jangan logout pengguna
      if (isNetworkError(err)) {
        pendingSessionRetry = session;
        const cached = loadCachedProfile(session.user.id);
        online = false;
        if (cached) {
          userProfile = cached;
          removeAuthOverlay();
          if (ctx.applyUserProfile) ctx.applyUserProfile(cached);
          if (ctx.showToast) {
            ctx.showToast('Sinyal lemah: menampilkan data terakhir. Akan sinkron otomatis saat online.');
          }
        } else {
          ensureAuthOverlay('Koneksi ke server terputus. Sesi kamu tetap tersimpan — tunggu sinyal stabil lalu muat ulang.');
        }
        return;
      }

      // Error akun asli (tidak terdaftar / nonaktif / ditolak RLS): logout normal
      pendingSessionRetry = null;
      clearCachedProfile();
      await sb.auth.signOut();
      ensureAuthOverlay((err && err.message) || 'Gagal memuat profil peran akun.');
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

    // Deteksi jika halaman dibuka dari tautan email Reset Password
    const hashStr = String(window.location.hash || '');
    const searchParams = new URLSearchParams(window.location.search || '');
    if (hashStr.includes('type=recovery') || searchParams.get('type') === 'recovery') {
      authRecoveryMode = true;
    }

    sb = window.supabase.createClient(cfg.url, cfg.anonKey, {
      auth: { persistSession: true, autoRefreshToken: true }
    });

    sb.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        authRecoveryMode = true;
        ensureAuthOverlay('', 'reset');
        return;
      }
      if (event === 'SIGNED_OUT') {
        online = false;
        userProfile = null;
        pendingSessionRetry = null;
        clearCachedProfile();
        hydrated = false;
        syncPending = false;
        clearTimeout(syncTimer);
        if (realtimeChannel) { try { sb.removeChannel(realtimeChannel); } catch (e) {} }
        if (!authSuppressSignOut) ensureAuthOverlay();
      }
    });

    // Muat ulang otomatis saat HP bangun / sinyal kembali
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        if (pendingSessionRetry) bootstrapSession(pendingSessionRetry);
        else if (online) scheduleReload();
      }
    });
    window.addEventListener('online', () => {
      if (pendingSessionRetry) bootstrapSession(pendingSessionRetry);
      else if (online) scheduleReload();
    });

    window.addEventListener('beforeunload', e => {
      if (syncPending || isSyncing) { e.preventDefault(); e.returnValue = ''; }
    });

    try {
      const { data } = await sb.auth.getSession();
      await bootstrapSession(data ? data.session : null);
    } catch (err) {
      console.error('[PTBAL_CLOUD] getSession err:', err);
      ensureAuthOverlay('Gagal membaca sesi login saat ini. Coba muat ulang halaman.');
    }
  }