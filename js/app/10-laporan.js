'use strict';

// ============================================================
// 9. LAYAR LAPORAN & EKSPOR ECOUNT
// ============================================================
function exportAllJoCsv() {
  const header = ['Job Order No', 'Flight Number', 'Customer', 'Item Name', 'Qty Produksi', 'Tgl Kirim', 'Prioritas', 'Area', 'Mesin', 'Kesiapan', 'Qty Baik', 'Qty Reject', 'Status Kirim'];
  const rows = state.jos.map(j => [
    j.job_order_no, j.flight_no, j.customer_name, j.item_name, j.qty_produksi,
    j.delivery_date, calcPriority(j, state.priorityDays), j.area, j.mesin, j.readiness,
    j.qty_baik_akhir || 0, j.qty_reject_akhir || 0, j.terkirim ? 'TERKIRIM' : 'BERJALAN'
  ]);
  const csv = [header, ...rows].map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `PTBAL_Rekap_JO_${TODAY_ISO}.csv`;
  a.click();
  addLog('EKSPOR_CSV', '-', `Ekspor rekap ${rows.length} JO ke CSV.`);
  showToast(`Rekap ${rows.length} JO berhasil diunduh (.csv).`);
}

function renderLaporan(el) {
  const totalJo = state.jos.length;
  const terkirim = state.jos.filter(j => j.terkirim);
  const telat = state.jos.filter(j => isLate(j));
  const totalBaik = state.jos.reduce((s, j) => s + (j.qty_baik_akhir || 0), 0);
  const totalReject = state.jos.reduce((s, j) => s + (j.qty_reject_akhir || 0), 0);
  const rejectRate = (totalBaik + totalReject) > 0 ? ((totalReject / (totalBaik + totalReject)) * 100).toFixed(2) : '0.00';

  const byArea = {};
  state.jos.forEach(j => {
    const k = j.area || 'Lainnya';
    if (!byArea[k]) byArea[k] = { area: k, aktif: 0, selesai: 0, qtyAktif: 0, reject: 0 };
    if (j.terkirim) byArea[k].selesai++;
    else { byArea[k].aktif++; byArea[k].qtyAktif += (j.qty_produksi || 0); }
    byArea[k].reject += (j.qty_reject_akhir || 0);
  });

  el.innerHTML = `
    <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-bottom:16px">
      <div>
        <h2 style="margin:0;font-size:18px;font-weight:800">Laporan Kinerja &amp; Ekspor ECOUNT</h2>
        <div class="jo-meta">Rekap kapasitas area, daftar keterlambatan, tingkat reject, serta file siap impor GR2 ECOUNT.</div>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:8px">
        <button class="btn" id="btnExpAllCsv">Unduh Rekap Semua JO (.csv)</button>
        <button class="btn btn-primary" id="btnExpGr2">Ekspor Goods Receipt II ECOUNT (.csv)</button>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card"><div class="kpi-lbl">Total JO Terdaftar</div><div class="kpi-val tnum">${totalJo}</div></div>
      <div class="kpi-card"><div class="kpi-lbl">JO Selesai &amp; Terkirim</div><div class="kpi-val tnum" style="color:var(--ok-text)">${terkirim.length}</div></div>
      <div class="kpi-card"><div class="kpi-lbl">JO Lewat Tanggal Kirim</div><div class="kpi-val tnum" style="color:var(--err-text)">${telat.length}</div></div>
      <div class="kpi-card"><div class="kpi-lbl">Total Hasil Baik</div><div class="kpi-val tnum">${fmtNum(totalBaik)}</div><div class="kpi-sub">pcs tercatat QC/Akhir</div></div>
      <div class="kpi-card"><div class="kpi-lbl">Tingkat Reject</div><div class="kpi-val tnum" style="color:${Number(rejectRate) > 2 ? 'var(--err-text)' : 'var(--ok-text)'}">${rejectRate}%</div><div class="kpi-sub">${fmtNum(totalReject)} pcs reject</div></div>
    </div>

    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:16px">
      <div class="card">
        <h3 class="card-title">Rekap per Area Produksi</h3>
        <div class="table-wrap" style="box-shadow:none">
          <table>
            <thead><tr><th>Area</th><th class="num">JO Aktif</th><th class="num">Beban Qty</th><th class="num">Selesai</th><th class="num">Reject</th></tr></thead>
            <tbody>
              ${Object.values(byArea).map(a => `
                <tr>
                  <td><strong>${esc(a.area)}</strong></td>
                  <td class="num">${a.aktif}</td>
                  <td class="num">${fmtNum(a.qtyAktif)}</td>
                  <td class="num">${a.selesai}</td>
                  <td class="num">${fmtNum(a.reject)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <h3 class="card-title">Daftar JO Terlambat / Risiko Kirim</h3>
        <div class="table-wrap" style="box-shadow:none">
          <table>
            <thead><tr><th>Flight &amp; JO</th><th>Customer</th><th>Mesin</th><th>Tgl Kirim</th></tr></thead>
            <tbody>
              ${telat.map(j => `
                <tr data-rep-jo="${esc(j.job_order_no)}" style="cursor:pointer">
                  <td><strong>${esc(j.flight_no)}</strong><div class="jo-meta tnum">${esc(j.job_order_no)}</div></td>
                  <td>${esc(j.customer_name)}</td>
                  <td>${esc(j.mesin)}</td>
                  <td class="tnum"><span class="badge b-err">${fmtDate(j.delivery_date)}</span></td>
                </tr>
              `).join('') || '<tr><td colspan="4" style="text-align:center;padding:18px;color:var(--ok-text);font-weight:700">Tidak ada JO terlambat saat ini.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
  document.getElementById('btnExpAllCsv').onclick = exportAllJoCsv;
  document.getElementById('btnExpGr2').onclick = exportGr2Csv;
  el.querySelectorAll('[data-rep-jo]').forEach(tr => tr.onclick = () => showJoDetailModal(tr.dataset.repJo));
}
