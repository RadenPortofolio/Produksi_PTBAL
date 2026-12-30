'use strict';
// === PTBAL_REDESIGN_V6_JS_END ===

// Theme toggle
const savedTheme = localStorage.getItem('ptbal_theme') || 'light';
document.documentElement.dataset.theme = savedTheme;
document.getElementById('btnTheme').textContent = savedTheme === 'dark' ? 'Mode Terang' : 'Mode Gelap';
document.getElementById('btnTheme').onclick = () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  localStorage.setItem('ptbal_theme', next);
  document.getElementById('btnTheme').textContent = next === 'dark' ? 'Mode Terang' : 'Mode Gelap';
  if (state.page === 'akun') render();
};

function applyUserProfile(profile) {
  if (!profile) return;
  const validRole = ROLES.some(r => r.id === profile.role) ? profile.role : 'sales';
  state.userProfile = {
    id: profile.id || '',
    email: profile.email || '',
    full_name: profile.full_name || '',
    role: validRole,
    divisi: profile.divisi || (ROLES.find(r => r.id === validRole)?.divisi || ''),
    mesin: profile.mesin || ''
  };
  state.role = validRole;
  state.hpUnlocked = true;
  document.body.classList.toggle('tv-mode', validRole === 'tv');
  const allowed = getAllowedMenus();
  if (!allowed.includes(state.page)) state.page = allowed[0];
  render();
}

function onRealtimeEvent(evt) {
  if (!evt) return;
  pushNotification(evt.title || 'Pembaruan Realtime', evt.body || '', evt.level || 'info', evt.joNo || '');
  if (evt.toast) showToast(evt.toast);
}

render();
if (window.PTBAL_CLOUD) {
  window.PTBAL_CLOUD.init({
    getState: () => state,
    setState: (s) => { state = s; },
    makeEmptyState,
    makeSampleState: makeEmptyState,
    applyUserProfile,
    onRealtimeEvent,
    clearUndo: () => { undoSnapshot = null; },
    render,
    showToast
  });
}
