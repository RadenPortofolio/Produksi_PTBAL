'use strict';

// ============================================================
// 11. RENDER UTAMA & EVENT GLOBAL
// ============================================================

function render() {
  renderShell();
  const allowedMenus = getAllowedMenus();
  const usePhoneHp = IS_PHONE && allowedMenus.includes('hp');
  document.body.classList.toggle('phone', usePhoneHp);
  document.body.classList.toggle('web', !usePhoneHp);
  if (usePhoneHp) state.page = 'hp';
  else if (state.page === 'hp' && !allowedMenus.includes('hp')) state.page = allowedMenus[0] || 'dashboard';
  else if (!IS_PHONE && state.page === 'hp' && allowedMenus.includes('dashboard') && !state.forceHpDesktop) state.page = 'dashboard';
  const main = document.getElementById('appMain');
  if (state.page === 'dashboard') renderDashboard(main);
  else if (state.page === 'papan') renderPapan(main);
  else if (state.page === 'jadwal') renderJadwal(main);
  else if (state.page === 'input') renderInput(main);
  else if (state.page === 'kelengkapan') renderKelengkapan(main);
  else if (state.page === 'antrean') renderAntreanHub(main);
  else if (state.page === 'histori') renderHistoriHub(main);
  else if (state.page === 'laporan') renderLaporan(main);
  else if (state.page === 'akun') renderAkun(main);
  else if (state.page === 'hp') renderHp(main);
  else renderDashboard(main);
}

// Mode otomatis: HP vs laptop (bisa dipaksa dengan ?mode=hp atau ?mode=web)
var forced = new URLSearchParams(location.search).get('mode');
var IS_PHONE = forced ? forced === 'hp' : /Android.+Mobile|iPhone|iPod/i.test(navigator.userAgent) || matchMedia('(pointer:coarse) and (max-width:820px)').matches;

// Dashboard sesuai desain
renderDashboard = (el) => {
  const ok = getAllowedMenus(), all = state.jos, act = all.filter(j => !j.terkirim);
  const run = act.filter(j => j.readiness === 'SIAP' && j.scheduled_today);
  const pr = j => calcPriority(j, state.priorityDays);
  const n = [1,2,3,4].map(i => act.filter(j => pr(j) === 'P' + i).length);
  let a = 0;
  const ring = ['#D3111F','#FB923C','#FACC15','#15803D'].map((c, i) => `${c} ${a}% ${a += n[i] / (act.length || 1) * 100}%`).join(',');
  const stat = (l, v, sub, bg, fg) => `<div class="d-stat" style="background:${bg}"><span>${l}</span><b style="color:${fg}">${v}</b><small>${sub}</small></div>`;
  const top = [...act].sort((x, y) => pr(x).localeCompare(pr(y)) || String(x.delivery_date).localeCompare(String(y.delivery_date))).slice(0, 4);
  const role = (ROLES.find(r => r.id === state.role) || {}).label || '';
  const mesin = state.machines.filter(m => !m.id.startsWith('00') && m.area !== 'Hot Cut & Fold').slice(0, 6).map(m => {
    const js = act.filter(j => PP.idMesinJo(j) === m.id);
    const pct = Math.round(js.reduce((s, j) => s + (j.qty_produksi || 0), 0) / (m.capShift || 1) * 100);
    const on = js.some(j => run.includes(j));
    return `<div class="d-row"><div><b>${esc(m.id)}</b><small>${js.length} JO</small></div><span class="badge ${on ? 'b-ok' : 'b-neu'}">${on ? 'Berjalan' : 'Idle'}</span><i><u style="width:${Math.min(100, pct)}%"></u></i><em>${pct}%</em></div>`;
  }).join('');
  el.innerHTML = `
  <div class="d-hero"><div><h2>Selamat datang, ${esc(role)}</h2><p>Pantau proses produksi secara real-time</p></div><img src="${LOGO_URI}" alt="PT BAL"></div>
  <div class="d-grid" style="--w:180px">
    ${stat('Total JO', all.length, `${act.length} masih aktif`, '#FCE4E7', '#B50E1B')}
    ${stat('On Process', run.length, 'Dijadwalkan hari ini', '#E4ECFD', '#1D4ED8')}
    ${stat('Selesai', all.length - act.length, 'Sudah terkirim', '#E1F3E4', '#166534')}
    ${stat('Pending', act.length - run.length, 'Antre / belum siap', '#FDEBDD', '#92400E')}
  </div>
  <div class="d-grid" style="--w:280px">
    <div class="card"><h3 class="card-title">Status Prioritas</h3><div class="d-pri"><div class="d-ring" style="background:conic-gradient(${ring})"><span><b>${act.length}</b>JO aktif</span></div>
      <div>${n.map((v, i) => `<p><span class="badge" style="background:var(--p${i+1}-bg);color:var(--p${i+1}-tx)">P${i+1}</span> <b>${v}</b></p>`).join('')}</div></div></div>
    <div class="card"><h3 class="card-title">Mesin Produksi</h3>${mesin}</div>
    <div class="card"><h3 class="card-title">Antrean Prioritas</h3>${top.map((j, i) => `<div class="d-row d-jo" data-jo="${esc(j.job_order_no)}">${i+1}<span class="badge" style="background:var(--${pr(j).toLowerCase()}-bg);color:var(--${pr(j).toLowerCase()}-tx)">${pr(j)}</span><div><b>${esc(j.flight_no)}</b><small>${esc(j.item_name)}</small></div></div>`).join('')}</div>
  </div>
  <div class="card d-quick">${[['input','Input JO'],['antrean','Atur Antrean'],['papan','Pantau Real-Time'],['histori','Histori'],['laporan','Laporan']].filter(x => ok.includes(x[0])).map(x => `<button class="btn" data-go="${x[0]}">${x[1]} →</button>`).join('')}</div>`;
  el.querySelectorAll('[data-go]').forEach(b => b.onclick = () => setPage(b.dataset.go));
  el.querySelectorAll('[data-jo]').forEach(b => b.onclick = () => showJoDetailModal(b.dataset.jo));
};

// Tampilan HP Produksi v7 — langsung terikat ke akun Supabase aktif (tanpa login dummy / PIN)
const baseHp = renderHp;
var M = { masuk: true, view: 'tugas', tab: 'antre' };
renderHp = el => {
  if (!IS_PHONE) return baseHp(el);
  const red = '#C1121F';
  const btn = (a, label, bg) => `<button class="m-btn" data-a="${a}"${bg ? ` style="background:${bg};border-color:${bg};color:#fff"` : ''}>${label}</button>`;
  const op = getOperator();
  const prof = state.userProfile || {};
  const my = j => j.steps.find(x => x.divisi === op.divisi);
  const q = state.jos.filter(j => {
    const i = j.steps.findIndex(x => x.divisi === op.divisi);
    if (j.terkirim || i < 0 || j.steps[i].status === 'SELESAI') return false;
    return op.divisi === 'Produksi' ? j.readiness === 'SIAP' : j.steps.slice(0, i).every(x => x.status === 'SELESAI');
  });
  const jalan = j => my(j) && (my(j).status === 'DIKERJAKAN' || my(j).status === 'BERHENTI');
  const act = (jo, id) => {
    state.hpActiveJo = jo; state.hpSubTab = 'mudah'; baseHp(el);
    const b = document.getElementById(id);
    render();
    if (b) b.onclick(); else showToast('Aksi ini belum tersedia untuk JO tersebut.');
  };
  el.onclick = e => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const [a, v] = b.dataset.a.split(':');
    if (a === 'notif') { openNotifModal(); return; }
    if (a === 'keluar') {
      confirmProdAction({
        title: 'Keluar dari Akun?',
        detail: 'Anda akan keluar dari akun ini dan perlu login ulang.',
        actionLabel: 'Ya, Keluar',
        actionClass: 'btn-err',
        onConfirm: () => {
          if (window.PTBAL_CLOUD && window.PTBAL_CLOUD.signOut) window.PTBAL_CLOUD.signOut();
          else showToast('Mode lokal (offline).');
        }
      });
      return;
    }
    if (a === 'nav') { stopCamera(); M.view = v; state.hpSubTab = v === 'scan' ? 'cari' : 'mudah'; }
    else if (a === 'tab') M.tab = v;
    else if (a === 'buka') { state.hpActiveJo = v; M.view = 'detail'; }
    else if (a === 'mulai') return act(v, 'btnHpMulai');
    else if (a === 'aksi') return act(state.hpActiveJo, v);
    else if (a === 'lapor') { const j = q.find(jalan); return j ? act(j.job_order_no, 'btnHpStop') : showToast('Mulai dulu JO-nya, baru bisa lapor masalah.'); }
    else if (a === 'ready') {
      const targetJo = state.jos.find(x => x.job_order_no === v);
      if (targetJo) {
        confirmProdAction({
          title: 'Tandai Material Siap?',
          jo: targetJo,
          detail: 'Material untuk JO ini akan ditandai <strong>SIAP</strong> dan masuk antrean produksi.',
          actionLabel: 'Ya, Kirim Sekarang',
          actionClass: 'btn-ok',
          onConfirm: () => { markJoReady([v], targetJo.flight_no); render(); }
        });
      }
      return;
    }
    render();
  };
  if (state.hpRejected) return baseHp(el);
  if (M.view === 'scan' && state.hpSubTab === 'mudah') M.view = 'detail';
  const cur = q.find(j => j.job_order_no === state.hpActiveJo);
  if (M.view === 'detail' && !cur) M.view = 'tugas';
  const nav = `<nav class="m-nav">${[['tugas','Tugas','M4 6h16M4 12h16M4 18h16'],['scan','Scan','M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M4 12h16'],['akun','Akun','M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0']].map(n => `<button data-a="nav:${n[0]}" class="${M.view === n[0] ? 'on' : ''}">${svgIcon(n[2], 18)}<br>${n[1]}</button>`).join('')}</nav>`;
  if (M.view === 'scan') {
    state.hpSubTab = 'cari'; baseHp(el);
    const old = el.querySelector('.hp-nav-btn'); if (old) old.parentElement.outerHTML = nav;
    return;
  }
  const kartu = (j, extra = '') => {
    const p = calcPriority(j, state.priorityDays), k = p.toLowerCase();
    const st = my(j) ? my(j).status : 'MENUNGGU';
    return `<div class="m-c" data-a="buka:${j.job_order_no}"><div class="m-row"><b>${esc(j.flight_no)} · -${getShortTail(j.job_order_no)}</b><div style="display:flex;gap:5px;align-items:center">${statusBadgeHtml(st)}<span class="badge" style="background:var(--${k}-bg);color:var(--${k}-tx)">${p}</span></div></div><small>${esc(j.job_order_no)} · ${esc(j.customer_name)}<br>${esc(j.item_name)} · <b>${fmtNum(j.qty_produksi)} pcs</b></small>${extra}</div>`;
  };
  let title = `${esc(op.divisi)} · ${esc(op.mesin)}`, sub = `${esc(op.nama)} — Hanya JO untuk divisimu`, body;
  if (M.view === 'detail') {
    state.hpSubTab = 'mudah'; baseHp(el);
    const aksi = [['btnHpMulai','▷ MULAI KERJA','#15803D'],['btnHpResume','▷ LANJUTKAN','#15803D'],['btnHpStop','⛔ ADA MASALAH (BERHENTI)','#B45309'],['btnHpSelesai','✓ SELESAI / SERAH','#1D4ED8'],['btnGdgTerima','TERIMA DI GUDANG',red],['btnGdgKirim','✓ KIRIM KE CUSTOMER','#15803D']].filter(x => document.getElementById(x[0]));
    title = 'Proses JO'; sub = esc(op.mesin);
    body = kartu(cur) + `<div style="text-align:center;margin:4px 0">${statusBadgeHtml(my(cur).status, 'Status: ')}</div>` + aksi.map(x => btn('aksi:' + x[0], x[1], x[2])).join('') + btn('nav:tugas', '← Kembali ke Daftar Tugas');
  } else if (M.view === 'akun') {
    const roleObj = ROLES.find(r => r.id === state.role) || ROLES[0];
    title = 'Akun Aktif'; sub = 'Terkunci sesuai login';
    body = `<div class="m-c"><b>${esc(op.nama)}</b><br><small>${esc(prof.email || '-')}</small><br><span class="badge b-info" style="margin-top:6px">${esc(roleObj.label)}</span><div style="margin-top:6px;font-size:12.5px;color:var(--text-muted)">Divisi: ${esc(op.divisi)} · Area: ${esc(op.mesin)}</div></div>`
      + btn('keluar', 'Keluar Akun', '#991B1B');
  } else if (M.view === 'siap') {
    title = 'Kesiapan Material'; sub = 'JO yang belum dicek / ditahan';
    const belum = state.jos.filter(j => !j.terkirim && j.readiness !== 'SIAP');
    body = (belum.length ? belum.map(j => kartu(j, btn('ready:' + j.job_order_no, '✓ Tandai Material Siap', '#15803D'))).join('') : '<div class="empty-box">Semua JO aktif sudah siap material.</div>') + btn('nav:tugas', '← Kembali');
  } else {
    const list = { antre: q.filter(j => !jalan(j)), kerja: q.filter(jalan), riwayat: state.jos.filter(j => my(j) && my(j).status === 'SELESAI') };
    body = `<div class="m-tabs">${[['antre','Antrean'],['kerja','Dikerjakan'],['riwayat','Riwayat']].map(t => btn('tab:' + t[0], `${t[1]} (${list[t[0]].length})`, M.tab === t[0] ? red : '')).join('')}</div>`
      + (list[M.tab].map(j => kartu(j, M.tab === 'antre' ? btn('mulai:' + j.job_order_no, '▷ Mulai Kerja', red) : '')).join('') || '<div class="empty-box">Belum ada JO di tab ini.</div>')
      + `<div class="m-foot">${op.divisi === 'Produksi' ? btn('nav:siap', 'Cek Kesiapan Material') : ''}<button class="m-btn" data-a="lapor" style="color:${red}">Lapor Masalah ke PPIC</button></div>`;
  }
  const bellHtml = `<button class="m-bell" data-a="notif" title="Notifikasi Realtime"><span>🔔</span><span class="notif-dot js-notif-badge" style="display:${state.notifUnread > 0 ? 'inline-flex' : 'none'}">${state.notifUnread > 99 ? '99+' : (state.notifUnread || 0)}</span></button>`;
  el.innerHTML = `<div class="m"><header class="m-h"><div class="m-hdr-top"><img src="${LOGO_URI}" alt="PT BAL">${bellHtml}</div><h2>${title}</h2><small>${sub}</small></header><div class="m-b">${body}</div>${nav}</div>`;
};