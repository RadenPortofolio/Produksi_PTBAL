'use strict';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard',      short: 'Beranda', icon: 'M3 13h8V3H3v10zm0 8h8v-6H3v6zm10 0h8V11h-8v10zm0-18v6h8V3h-8z' },
  { id: 'papan',     label: 'Papan Produksi', short: 'Papan',   icon: 'M4 5h4v14H4zM10 5h4v10h-4zM16 5h4v12h-4z' },
  { id: 'jadwal',    label: 'Jadwal (Gantt)', short: 'Jadwal',  icon: 'M4 6h9M8 12h11M4 18h7M4 3v18' },
  { id: 'input',     label: 'Input JO',       short: 'Input',   icon: 'M12 3v12m0 0l-4-4m4 4l4-4M4 17v2a2 2 0 002 2h12a2 2 0 002-2v-2' },
  { id: 'kelengkapan', label: 'Kelengkapan',    short: 'Kelengkapan', icon: 'M9 11l3 3L22 4 M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11' },
  { id: 'antrean',   label: 'Antrean Mesin',  short: 'Antrean', icon: 'M4 6h16M4 12h16M4 18h10' },
  { id: 'histori',   label: 'Histori',        short: 'Histori', icon: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z' },
  { id: 'laporan',   label: 'Laporan',        short: 'Laporan', icon: 'M9 17v-6m4 6V7m4 10v-3M5 21h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v14a2 2 0 002 2z' },
  { id: 'akun',      label: 'Akun & Akses',   short: 'Akun',    icon: 'M12 12a5 5 0 100-10 5 5 0 000 10zm0 2c-4.4 0-8 2.2-8 5v1h16v-1c0-2.8-3.6-5-8-5z' },
];

const MOBILE_ITEMS = [
  { id: 'hp',        short: 'Scan HP',  icon: 'M7 4h10a2 2 0 012 2v12a2 2 0 01-2 2H7a2 2 0 01-2-2V6a2 2 0 012-2zm5 13h.01' },
  { id: 'dashboard', short: 'Beranda',  icon: 'M3 13h8V3H3v10zm0 8h8v-6H3v6zm10 0h8V11h-8v10zm0-18v6h8V3h-8z' },
  { id: 'papan',     short: 'Papan',    icon: 'M4 5h4v14H4zM10 5h4v10h-4zM16 5h4v12h-4z' },
  { id: 'antrean',   short: 'Antrean',  icon: 'M4 6h16M4 12h16M4 18h10' },
  { id: 'histori',   short: 'Histori',  icon: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z' },
];

function svgIcon(pathD, size = 18) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${pathD}"></path></svg>`;
}

function getAllowedMenus() {
  const r = ROLES.find(x => x.id === state.role) || ROLES[0];
  return r.menus;
}

function setPage(p) {
  stopCamera();
  if (p !== 'hp') state.forceHpDesktop = false;
  if (p === 'siap') {
    if (getAllowedMenus().includes('kelengkapan')) p = 'kelengkapan';
    else { state.antreanTab = 'siap'; p = 'antrean'; }
  }
  if (p === 'lacak') { state.historiTab = 'lacak'; p = 'histori'; }
  const allowed = getAllowedMenus();
  state.page = allowed.includes(p) ? p : allowed[0];
  saveState();
  render();
}

function renderShell() {
  const allowed = getAllowedMenus();
  if (!allowed.includes(state.page)) state.page = allowed[0];

  const needSiap = state.jos.filter(j => !j.terkirim && j.readiness !== 'SIAP').length;
  const readyActiveCount = state.jos.filter(j => !j.terkirim && j.readiness === 'SIAP').length;

  const sbNav = document.getElementById('sbNav');
  sbNav.innerHTML = NAV_ITEMS.filter(it => allowed.includes(it.id)).map(it => {
    const cnt = it.id === 'kelengkapan' ? needSiap : (it.id === 'papan' ? readyActiveCount : '');
    return `<button class="nav-btn ${state.page === it.id ? 'active' : ''}" data-nav="${it.id}">
      ${svgIcon(it.icon)} <span>${it.label}</span>
      ${cnt !== '' && cnt > 0 ? `<span class="badge-cnt tnum">${cnt}</span>` : ''}
    </button>`;
  }).join('');
  sbNav.querySelectorAll('[data-nav]').forEach(b => b.onclick = () => setPage(b.dataset.nav));

  const mBar = document.getElementById('mobileBar');
  mBar.innerHTML = MOBILE_ITEMS.filter(it => allowed.includes(it.id)).map(it =>
    `<button class="${state.page === it.id ? 'active' : ''}" data-nav="${it.id}">
      ${svgIcon(it.icon, 18)}<span>${it.short}</span>
    </button>`
  ).join('');
  mBar.querySelectorAll('[data-nav]').forEach(b => b.onclick = () => setPage(b.dataset.nav));

  const curRoleObj = ROLES.find(r => r.id === state.role) || ROLES[0];
  const prof = state.userProfile;
  const uName = document.getElementById('sbUserName');
  const uRole = document.getElementById('sbUserRole');
  const uMail = document.getElementById('sbUserEmail');
  if (uName) uName.textContent = (prof && prof.full_name) ? prof.full_name : curRoleObj.label;
  if (uRole) uRole.textContent = `${curRoleObj.label} · ${curRoleObj.divisi}`;
  if (uMail) uMail.textContent = (prof && prof.email) ? prof.email : 'Mode Lokal';
  const btnNotif = document.getElementById('btnNotifBell');
  if (btnNotif) btnNotif.onclick = openNotifModal;
  updateNotifBadgeUI();
  const btnLo = document.getElementById('btnLogoutSidebar');
  if (btnLo) btnLo.onclick = () => {
    confirmProdAction({
      title: 'Keluar dari Akun?',
      detail: 'Anda akan keluar dari sesi aktif dan diminta login ulang dengan email & password PT BAL.',
      actionLabel: 'Ya, Keluar',
      actionClass: 'btn-err',
      onConfirm: () => {
        if (window.PTBAL_CLOUD && window.PTBAL_CLOUD.signOut) window.PTBAL_CLOUD.signOut();
        else showToast('Aplikasi berjalan dalam mode lokal (offline).');
      }
    });
  };

  const curNav = NAV_ITEMS.find(x => x.id === state.page);
  document.getElementById('pageTitle').textContent = state.page === 'hp' ? 'Mode HP Lantai Pabrik' : (curNav ? curNav.label : 'PT Berlian Artha Label');
  const todayLabel = new Date().toLocaleDateString('id-ID', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Jakarta' });
  document.getElementById('tbDate').textContent = todayLabel;

  const btnTv = document.getElementById('btnTvMode');
  btnTv.style.display = allowed.includes('papan') ? '' : 'none';
  btnTv.textContent = document.body.classList.contains('tv-mode') ? 'Keluar Mode TV' : 'Mode TV';
  btnTv.onclick = () => {
    document.body.classList.toggle('tv-mode');
    if (document.body.classList.contains('tv-mode')) setPage('papan');
    else render();
  };

  const btnQuickHp = document.getElementById('btnQuickHp');
  if (allowed.includes('hp')) {
    btnQuickHp.style.display = '';
    if (state.page === 'hp') {
      btnQuickHp.textContent = 'Tampilan Desktop';
      btnQuickHp.onclick = () => setPage(allowed.includes('dashboard') ? 'dashboard' : allowed[0]);
    } else {
      btnQuickHp.textContent = 'Mode HP';
      btnQuickHp.onclick = () => { state.forceHpDesktop = true; setPage('hp'); };
    }
  } else {
    btnQuickHp.style.display = 'none';
  }
}
