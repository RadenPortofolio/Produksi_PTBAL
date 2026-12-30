'use strict';

// ============================================================
// 7A. WRAPPER ANTREAN MESIN (SUB-TAB: ANTREAN & KESIAPAN MATERIAL)
// ============================================================
function renderAntreanHub(el) {
  const needSiap = state.jos.filter(j => !j.terkirim && j.readiness !== 'SIAP').length;
  const tab = state.antreanTab || 'mesin';
  el.innerHTML = `
    <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-bottom:14px">
      <div class="tabs">
        <button class="tab ${tab === 'mesin' ? 'active' : ''}" data-atab="mesin">Antrean &amp; Kapasitas Mesin</button>
        <button class="tab ${tab === 'siap' ? 'active' : ''}" data-atab="siap">Kesiapan Material &amp; Hold ${needSiap ? `<span class="badge b-warn" style="margin-left:5px">${needSiap}</span>` : ''}</button>
      </div>
      <div class="jo-meta">Kelola kapasitas shift, absensi operator, dan kesiapan bahan sebelum cetak.</div>
    </div>
    <div id="antreanBody"></div>
  `;
  el.querySelectorAll('[data-atab]').forEach(b => b.onclick = () => { state.antreanTab = b.dataset.atab; render(); });
  const body = document.getElementById('antreanBody');
  if (tab === 'siap') renderKesiapan(body);
  else renderAntrean(body);
}

// ============================================================
// 8A. WRAPPER HISTORI (SUB-TAB: AUDIT LOG & LACAK PROGRES JO)
// ============================================================
function renderHistoriHub(el) {
  const tab = state.historiTab || 'log';
  el.innerHTML = `
    <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-bottom:14px">
      <div class="tabs">
        <button class="tab ${tab === 'log' ? 'active' : ''}" data-htab="log">Audit Log Aktivitas (${state.logs.length})</button>
        <button class="tab ${tab === 'lacak' ? 'active' : ''}" data-htab="lacak">Lacak Progres JO</button>
      </div>
      <div class="jo-meta">Log scan, jadwal, dan blokir alur tercatat otomatis.</div>
    </div>
    <div id="historiBody"></div>
  `;
  el.querySelectorAll('[data-htab]').forEach(b => b.onclick = () => { state.historiTab = b.dataset.htab; render(); });
  const body = document.getElementById('historiBody');
  if (tab === 'lacak') {
    renderLacak(body, true);
    return;
  }

  const divFilter = state.historiDiv || 'ALL';
  const q = (state.historiQuery || '').toLowerCase().trim();
  const filtered = state.logs.filter(l => {
    if (divFilter !== 'ALL' && l.divisi !== divFilter) return false;
    if (q && !`${l.jo} ${l.user} ${l.aksi} ${l.detail} ${l.divisi}`.toLowerCase().includes(q)) return false;
    return true;
  });
  const divs = ['ALL', ...new Set(state.logs.map(l => l.divisi).filter(Boolean))];

  body.innerHTML = `
    <div class="filter-bar">
      <input class="input" id="histSearch" value="${esc(state.historiQuery || '')}" placeholder="Cari No. JO, nama operator, atau aksi..." style="max-width:340px">
      <select class="select" id="histDiv" style="max-width:190px">
        ${divs.map(d => `<option value="${esc(d)}" ${d === divFilter ? 'selected' : ''}>${d === 'ALL' ? 'Semua Divisi' : esc(d)}</option>`).join('')}
      </select>
      <span class="jo-meta" style="margin-left:auto">Menampilkan <strong class="tnum">${filtered.length}</strong> catatan</span>
    </div>
    <div class="table-wrap">
      <table>
        <thead><tr><th>Waktu</th><th>Pengguna</th><th>Divisi</th><th>No. JO</th><th>Aksi</th><th>Keterangan</th></tr></thead>
        <tbody>
          ${filtered.map(l => `
            <tr>
              <td class="tnum" style="white-space:nowrap">${esc(l.ts)}</td>
              <td><strong>${esc(l.user)}</strong></td>
              <td><span class="badge b-neu">${esc(l.divisi || '-')}</span></td>
              <td class="tnum">${l.jo && l.jo !== '-' ? `<a href="#" data-log-jo="${esc(l.jo)}" style="color:var(--accent);font-weight:800;text-decoration:none">${esc(l.jo)}</a>` : '-'}</td>
              <td><span class="badge ${String(l.aksi).includes('TOLAK') || String(l.aksi).includes('TAHAN') || String(l.aksi).includes('STOP') ? 'b-err' : 'b-info'}">${esc(l.aksi)}</span></td>
              <td>${esc(l.detail)}</td>
            </tr>
          `).join('') || '<tr><td colspan="6" style="text-align:center;padding:20px;color:var(--text-muted)">Tidak ada log yang cocok.</td></tr>'}
        </tbody>
      </table>
    </div>
  `;
  const hInp = document.getElementById('histSearch');
  hInp.oninput = () => {
    state.historiQuery = hInp.value;
    render();
    const x = document.getElementById('histSearch');
    if (x) { x.focus(); x.setSelectionRange(x.value.length, x.value.length); }
  };
  document.getElementById('histDiv').onchange = (e) => { state.historiDiv = e.target.value; render(); };
  body.querySelectorAll('[data-log-jo]').forEach(a => a.onclick = (e) => { e.preventDefault(); showJoDetailModal(a.dataset.logJo); });
}
