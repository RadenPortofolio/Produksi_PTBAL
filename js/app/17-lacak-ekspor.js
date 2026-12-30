'use strict';

// ============================================================
// 10. LAYAR 6: LACAK PER FLIGHT & HISTORI / EKSPOR GR2
// ============================================================

async function exportGr2Csv() {
  const ds = (typeof getFullJosDataset === 'function')
    ? await getFullJosDataset(true)
    : { rows: state.jos, fromCloud: false };

  const rows = (ds.rows || []).filter(j =>
    j.terkirim || (Array.isArray(j.steps) && j.steps.some(s => s.status === 'SELESAI'))
  );
  const headers = [
    'Job Order No.', 'Flight Number', 'P.O Customer', 'Customer',
    'Item Code', 'Qty Produksi', 'Qty Baik Akhir', 'Status Web',
    'Status ECOUNT', 'Mesin', 'Tgl Kirim'
  ];
  const escCsv = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = [
    headers.map(escCsv).join(','),
    ...rows.map(j => [
      j.job_order_no, j.flight_no, j.po_customer, j.customer_name,
      j.item_code, j.qty_produksi, j.terkirim ? (j.qty_baik_akhir || 0) : 0,
      j.terkirim ? 'TERKIRIM (SIAP GR2)' : getBoardColumn(j).toUpperCase(),
      j.progress_ecount, j.mesin, fmtDate(j.delivery_date)
    ].map(escCsv).join(','))
  ].join('\n');

  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Rekonsiliasi_GR2_PTBAL_${TODAY_ISO}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);

  const labelSumber = ds.fromCloud ? 'Cloud Penuh' : 'Memori Lokal';
  addLog('EKSPOR GR2', 'CSV', `Unduh CSV rekonsiliasi GR2 (${rows.length} baris, ${labelSumber}).`);
  saveState();
  showToast(`CSV Rekonsiliasi GR2 (${rows.length} baris · ${labelSumber}) berhasil diunduh.`);
}

function renderLacak(el, embeddedInHistori = false) {
  const canSeeLog = ['master', 'ppic'].includes(state.role);
  if (!canSeeLog || embeddedInHistori) state.lacakTab = 'lacak';

  const q = state.lacakQuery.trim().toLowerCase();
  const matched = state.jos.filter(j => !q || [j.flight_no, j.job_order_no, j.customer_name, j.po_customer, j.item_name].some(v => String(v||'').toLowerCase().includes(q)));

  // Kelompokkan berdasarkan Flight Number (1 Flight -> Banyak JO)
  const flMap = new Map();
  matched.forEach(j => {
    const k = j.flight_no || 'LAINNYA';
    if (!flMap.has(k)) flMap.set(k, []);
    flMap.get(k).push(j);
  });

  el.innerHTML = `
    ${!embeddedInHistori ? `
      <div class="toolbar">
        <div class="chip-group">
          <button class="chip ${state.lacakTab==='lacak'?'active':''}" id="tabLacak">Lacak Flight &amp; JO</button>
          ${canSeeLog ? `<button class="chip ${state.lacakTab==='log'?'active':''}" id="tabLog">Audit Log Permanen (${state.logs.length})</button>` : ''}
        </div>
        ${canSeeLog ? `<button class="btn btn-primary" id="btnExportGr2" style="margin-left:auto">Unduh CSV Rekonsiliasi GR2</button>` : ''}
      </div>
    ` : ''}

    ${state.lacakTab === 'lacak' ? `
      <div class="toolbar">
        <input class="input" id="lacakSearch" placeholder="Cari Flight, No. JO, PO, atau Customer..." value="${esc(state.lacakQuery)}" style="flex:1;min-width:230px">
        <button class="btn btn-sm btn-primary" id="btnLacakScanCam">📷 Scan Foto JO</button>
        <button class="btn btn-sm" data-lq="">Tampilkan Semua</button>
        ${embeddedInHistori && canSeeLog ? `<button class="btn btn-sm btn-primary" id="btnExportGr2">Unduh CSV GR2</button>` : ''}
      </div>

      ${flMap.size === 0 ? `<div class="empty-box">Tidak ada Flight / JO yang cocok dengan "${esc(state.lacakQuery)}".</div>` :
        [...flMap.entries()].map(([fl, jos]) => {
          const doneCnt = jos.filter(j => j.terkirim).length;
          return `<div class="flight-group">
            <div class="fg-head">
              <div>
                <span class="fg-code tnum">${esc(fl)}</span>
                <span class="badge b-info" style="margin-left:6px">${doneCnt}/${jos.length} JO Terkirim</span>
                <span style="font-size:13px;color:var(--text-muted);margin-left:8px">${esc(jos[0].customer_name)}</span>
              </div>
              <span class="jo-meta">1 Flight menaungi ${jos.length} JO</span>
            </div>
            <div class="fg-list">
              ${jos.map(j => {
                const pr = calcPriority(j, state.priorityDays);
                const curIdx = getCurrentStepIdx(j);
                return `<div class="fg-row" style="cursor:pointer" data-lacak-jo="${esc(j.job_order_no)}">
                  <div style="flex:1;min-width:250px">
                    <div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px">
                      <span class="badge b-${pr.toLowerCase()}">${pr}</span>
                      <strong class="tnum">${esc(j.job_order_no)}</strong>
                      <span class="badge b-neu">${esc(j.mesin)}</span>
                      <span class="badge ${j.terkirim?'b-ok':(isLate(j)?'b-err':'b-neu')}">${j.terkirim?'TERKIRIM':'Kirim '+fmtDate(j.delivery_date)}</span>
                    </div>
                    <div style="font-size:13px;margin-top:4px">${esc(j.item_name)} · <strong class="tnum">${fmtNum(j.qty_produksi)} pcs</strong></div>
                    <div class="route-pills" style="margin-top:6px">
                      <span class="r-pill ${j.readiness==='SIAP'?'done':(j.readiness==='TAHAN'?'now':'')}">Material: ${esc(j.readiness)}</span>
                      ${j.steps.map((s, i) => `<span class="r-pill ${s.status==='SELESAI'?'done':(i===curIdx && j.readiness==='SIAP'?'now':'')}">${esc(s.divisi)}: ${esc(s.status)}</span>`).join('')}
                    </div>
                  </div>
                  <button class="btn btn-sm">Detail</button>
                </div>`;
              }).join('')}
            </div>
          </div>`;
        }).join('')
      }
    ` : `
      <div class="table-wrap">
        <table>
          <thead><tr><th>Waktu</th><th>Petugas</th><th>Divisi</th><th>No. JO</th><th>Aksi</th><th>Keterangan (Permanen)</th></tr></thead>
          <tbody>
            ${state.logs.map(l => `<tr>
              <td class="tnum" style="white-space:nowrap">${esc(l.ts)}</td>
              <td><strong>${esc(l.user)}</strong></td>
              <td><span class="badge b-neu">${esc(l.divisi)}</span></td>
              <td class="tnum">${esc(l.jo)}</td>
              <td><span class="badge ${l.aksi.includes('DITOLAK')||l.aksi.includes('BERHENTI')?'b-err':(l.aksi.includes('TAHAN')?'b-warn':(l.aksi.includes('SIAP')||l.aksi.includes('KIRIM')||l.aksi.includes('SELESAI')?'b-ok':'b-info'))}">${esc(l.aksi)}</span></td>
              <td>${esc(l.detail)}</td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>
    `}
  `;

  const tLac = document.getElementById('tabLacak');
  if (tLac) tLac.onclick = () => { state.lacakTab = 'lacak'; render(); };
  const tLog = document.getElementById('tabLog');
  if (tLog) tLog.onclick = () => { state.lacakTab = 'log'; render(); };
  const bExp = document.getElementById('btnExportGr2');
  if (bExp) bExp.onclick = exportGr2Csv;

  if (state.lacakTab === 'lacak') {
    const inp = document.getElementById('lacakSearch');
    inp.oninput = () => { state.lacakQuery = inp.value; render(); const x = document.getElementById('lacakSearch'); x.focus(); x.setSelectionRange(x.value.length, x.value.length); };
    const bLScan = document.getElementById('btnLacakScanCam');
    if (bLScan) bLScan.onclick = () => openJoScanModal('lacak');
    el.querySelectorAll('[data-lq]').forEach(b => b.onclick = () => { state.lacakQuery = b.dataset.lq; render(); });
    el.querySelectorAll('[data-lacak-jo]').forEach(r => r.onclick = () => showJoDetailModal(r.dataset.lacakJo));
  }
}
