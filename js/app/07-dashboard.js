'use strict';


// ============================================================
// 5A. LAYAR DASHBOARD UTAMA
// ============================================================
function renderDashboard(el) {
  const allowed = getAllowedMenus();
  const active = state.jos.filter(j => !j.terkirim);
  const selesai = state.jos.filter(j => j.terkirim);
  const p1List = active.filter(j => calcPriority(j, state.priorityDays) === 'P1');
  const lateList = active.filter(j => isLate(j));
  const holdList = active.filter(j => j.readiness === 'TAHAN');
  const belumSiap = active.filter(j => j.readiness !== 'SIAP');
  const totalQtyAktif = active.reduce((s, j) => s + (j.qty_produksi || 0), 0);

  const urgent = [...active].sort((a, b) => {
    const pa = calcPriority(a, state.priorityDays);
    const pb = calcPriority(b, state.priorityDays);
    if (pa !== pb) return pa.localeCompare(pb);
    return (a.delivery_date || '9999').localeCompare(b.delivery_date || '9999');
  }).slice(0, 6);

  const mLoads = state.machines.filter(m => m.id !== '00 (Belum Ada Mesin)').map(m => {
    const jobs = active.filter(j => j.mesin === m.id);
    const qty = jobs.reduce((s, j) => s + (j.qty_produksi || 0), 0);
    const effCap = Math.round((m.capShift || 1) * Math.min(1, (m.hadirOp || 0) / Math.max(1, m.stdOp || 1)));
    const pct = effCap > 0 ? Math.min(160, Math.round((qty / effCap) * 100)) : 0;
    return { ...m, jobsCount: jobs.length, qty, effCap, pct };
  });

  el.innerHTML = `
    <div style="background:linear-gradient(135deg,#B50E1B 0%,#8E0913 65%,#790610 100%);color:#fff;border-radius:20px;padding:20px 24px;margin-bottom:18px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:14px;box-shadow:0 10px 26px rgba(121,6,16,.2)">
      <div>
        <div style="font-size:12px;font-weight:700;opacity:.85;text-transform:uppercase;letter-spacing:.05em">Sistem Tracking &amp; Jadwal Produksi</div>
        <h2 style="margin:4px 0 4px;font-size:22px;font-weight:800">Ringkasan Operasional Hari Ini</h2>
        <div style="font-size:13.5px;color:#FDE8EA">Total beban aktif <strong class="tnum">${fmtNum(totalQtyAktif)} pcs</strong> dari <strong>${active.length} JO berjalan</strong> · ${lateList.length} JO melewati tanggal kirim.</div>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:8px">
        ${allowed.includes('input') ? `<button class="btn btn-sm" id="dashGoInput" style="background:#fff;color:#960A15;border:none">+ Input JO Baru</button>` : ''}
        ${allowed.includes('papan') ? `<button class="btn btn-sm" id="dashGoPapan" style="background:rgba(255,255,255,.16);color:#fff;border:1px solid rgba(255,255,255,.3)">Buka Papan Produksi</button>` : ''}
        ${allowed.includes('hp') ? `<button class="btn btn-sm" id="dashGoHp" style="background:rgba(255,255,255,.16);color:#fff;border:1px solid rgba(255,255,255,.3)">Mode HP Lantai Pabrik</button>` : ''}
        ${!allowed.includes('papan') && allowed.includes('histori') ? `<button class="btn btn-sm" id="dashGoLacakHero" style="background:#fff;color:#960A15;border:none">Lacak Progres JO</button>` : ''}
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card"><div class="kpi-lbl">JO Aktif</div><div class="kpi-val tnum">${active.length}</div><div class="kpi-sub">${fmtNum(totalQtyAktif)} pcs total</div></div>
      <div class="kpi-card"><div class="kpi-lbl">Prioritas P1 (Urgent)</div><div class="kpi-val tnum" style="color:var(--accent)">${p1List.length}</div><div class="kpi-sub">Ambang dekat &le; ${state.priorityDays} hari</div></div>
      <div class="kpi-card"><div class="kpi-lbl">Terlambat / Overdue</div><div class="kpi-val tnum" style="color:var(--err-text)">${lateList.length}</div><div class="kpi-sub">Perlu dorong di lantai pabrik</div></div>
      <div class="kpi-card"><div class="kpi-lbl">Menunggu Kesiapan / Hold</div><div class="kpi-val tnum" style="color:var(--warn-text)">${belumSiap.length}</div><div class="kpi-sub">${holdList.length} JO sedang ditahan</div></div>
      <div class="kpi-card"><div class="kpi-lbl">Sudah Terkirim</div><div class="kpi-val tnum" style="color:var(--ok-text)">${selesai.length}</div><div class="kpi-sub">Siap rekap GR2 ECOUNT</div></div>
    </div>

    <div class="dash-2col">
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px">
          <div>
            <h3 style="margin:0;font-size:16px;font-weight:800">JO Prioritas &amp; Perlu Perhatian</h3>
            <div class="jo-meta">Klik baris untuk detail rute &amp; aksi cepat.</div>
          </div>
          ${allowed.includes('papan') ? `<button class="btn btn-sm" id="dashSeeAllPapan">Lihat Semua</button>` : (allowed.includes('histori') ? `<button class="btn btn-sm" id="dashGoLacakCard">Lacak JO</button>` : '')}
        </div>
        <div class="table-wrap" style="box-shadow:none">
          <table>
            <thead><tr><th>Prio</th><th>Flight &amp; JO</th><th>Customer</th><th>Mesin</th><th>Tgl Kirim</th><th>Status</th></tr></thead>
            <tbody>
              ${urgent.map(j => {
                const p = calcPriority(j, state.priorityDays);
                const late = isLate(j);
                return `<tr data-dash-jo="${esc(j.job_order_no)}" style="cursor:pointer">
                  <td><span class="badge b-${p.toLowerCase()}">${p}</span></td>
                  <td><div class="tnum" style="font-weight:800">${esc(j.flight_no || '-')}</div><div class="jo-meta tnum">${esc(j.job_order_no)}</div></td>
                  <td><div style="font-weight:700">${esc(j.customer_name)}</div><div class="jo-meta">${fmtNum(j.qty_produksi)} pcs</div></td>
                  <td>${esc(j.mesin)}</td>
                  <td class="tnum">${fmtDate(j.delivery_date)} ${late ? '<span class="badge b-err">Telat</span>' : ''}</td>
                  <td><span class="badge ${j.readiness === 'SIAP' ? 'b-ok' : (j.readiness === 'TAHAN' ? 'b-err' : 'b-warn')}">${esc(j.readiness)}</span></td>
                </tr>`;
              }).join('') || '<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:18px">Semua JO telah selesai terkirim.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>

      <div style="display:flex;flex-direction:column;gap:16px">
        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
            <h3 style="margin:0;font-size:16px;font-weight:800">Beban Mesin Hari Ini</h3>
            ${allowed.includes('antrean') ? `<button class="btn btn-sm" id="dashGoAntrean">Atur Antrean</button>` : ''}
          </div>
          <div style="display:flex;flex-direction:column;gap:11px">
            ${mLoads.map(m => `
              <div>
                <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:4px">
                  <strong>${esc(m.id)}</strong>
                  <span class="tnum" style="color:var(--text-muted)">${m.jobsCount} JO · ${fmtNum(m.qty)} / ${fmtNum(m.effCap)} pcs (${m.pct}%)</span>
                </div>
                <div class="prog-bar"><div class="prog-fill" style="width:${Math.min(100, m.pct)}%;background:${m.pct > 100 ? '#DC2626' : (m.pct > 80 ? '#D97706' : '#15803D')}"></div></div>
              </div>
            `).join('')}
          </div>
        </div>

        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
            <h3 style="margin:0;font-size:16px;font-weight:800">Aktivitas Terbaru</h3>
            ${allowed.includes('histori') ? `<button class="btn btn-sm" id="dashGoHistori">Semua Log</button>` : ''}
          </div>
          <div style="display:flex;flex-direction:column;gap:8px">
            ${state.logs.slice(0, 5).map(l => `
              <div style="padding:9px 11px;border-radius:12px;background:var(--surface-2);border:1px solid var(--border);font-size:12.5px">
                <div style="display:flex;justify-content:space-between;gap:6px">
                  <strong>${esc(l.aksi)}</strong>
                  <span class="tnum" style="color:var(--text-muted)">${esc(l.ts)}</span>
                </div>
                <div style="color:var(--text-muted);margin-top:2px">${esc(l.user)} · <span class="tnum">${esc(l.jo)}</span> — ${esc(l.detail)}</div>
              </div>
            `).join('') || '<div class="jo-meta">Belum ada aktivitas tercatat.</div>'}
          </div>
        </div>
      </div>
    </div>
  `;

  const bIn = document.getElementById('dashGoInput'); if (bIn) bIn.onclick = () => setPage('input');
  const bPa = document.getElementById('dashGoPapan'); if (bPa) bPa.onclick = () => setPage('papan');
  const bHp = document.getElementById('dashGoHp'); if (bHp) bHp.onclick = () => setPage('hp');
  const bAll = document.getElementById('dashSeeAllPapan'); if (bAll) bAll.onclick = () => setPage('papan');
  const bAnt = document.getElementById('dashGoAntrean'); if (bAnt) bAnt.onclick = () => setPage('antrean');
  const bHis = document.getElementById('dashGoHistori'); if (bHis) bHis.onclick = () => setPage('histori');
  const bLh = document.getElementById('dashGoLacakHero'); if (bLh) bLh.onclick = () => setPage('lacak');
  const bLc = document.getElementById('dashGoLacakCard'); if (bLc) bLc.onclick = () => setPage('lacak');
  el.querySelectorAll('[data-dash-jo]').forEach(tr => tr.onclick = () => showJoDetailModal(tr.dataset.dashJo));
}
