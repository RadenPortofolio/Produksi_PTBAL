'use strict';

// ============================================================
// 9. LAYAR LAPORAN & EKSPOR ECOUNT (GELOMBANG 3 — DUKUNGAN ARSIP CLOUD)
// ============================================================

// Cache sementara hasil tarik data penuh agar tidak bolak-balik ke Cloud saat tombol ditekan
let laporanCloudRows = null;
let laporanLoadingCloud = false;

// Helper agar teks berisi koma, kutip, atau baris baru tetap rapi di Excel
function csvEscape(val) {
  return `"${String(val ?? '').replace(/"/g, '""')}"`;
}

// Ambil dataset penuh dari Cloud (jika online), atau fallback ke memori state.jos
async function getFullJosDataset(showInfo = true) {
  const cloud = window.PTBAL_CLOUD;
  if (cloud && cloud.isOnline() && typeof cloud.fetchAllJobsForExport === 'function') {
    if (showInfo && typeof showToast === 'function') showToast('Mengambil seluruh data JO dari Cloud...');
    const res = await cloud.fetchAllJobsForExport();
    if (!res.error && Array.isArray(res.rows)) {
      laporanCloudRows = res.rows;
      return { rows: res.rows, fromCloud: true };
    }
    if (showInfo && typeof showToast === 'function') showToast('Gagal tarik penuh dari Cloud, memakai data di layar.');
  }
  return { rows: Array.isArray(state.jos) ? state.jos : [], fromCloud: false };
}

async function exportAllJoCsv() {
  const ds = await getFullJosDataset(true);
  const jos = ds.rows;
  const header = [
    'Job Order No', 'Flight Number', 'Customer', 'Item Name',
    'Qty Produksi', 'Tgl Kirim', 'Prioritas', 'Area', 'Mesin',
    'Kesiapan', 'Qty Baik', 'Qty Reject', 'Status Kirim'
  ];
  const rows = jos.map(j => [
    j.job_order_no, j.flight_no, j.customer_name, j.item_name,
    j.qty_produksi, j.delivery_date, calcPriority(j, state.priorityDays),
    j.area, j.mesin, j.readiness, j.qty_baik_akhir || 0,
    j.qty_reject_akhir || 0, j.terkirim ? 'TERKIRIM' : 'BERJALAN'
  ]);
  const csv = [header, ...rows].map(r => r.map(csvEscape).join(',')).join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `PTBAL_Rekap_JO_${TODAY_ISO}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);

  const labelSumber = ds.fromCloud ? 'Cloud Penuh' : 'Memori Lokal';
  addLog('EKSPOR_CSV', '-', `Ekspor rekap ${rows.length} JO (${labelSumber}) ke CSV.`);
  saveState();
  showToast(`Rekap ${rows.length} JO (${labelSumber}) berhasil diunduh (.csv).`);
}

function renderLaporan(el) {
  const isOnline = window.PTBAL_CLOUD && window.PTBAL_CLOUD.isOnline();
  const canFetchFull = isOnline && typeof window.PTBAL_CLOUD.fetchAllJobsForExport === 'function';
  const recentDays = (window.PTBAL_CLOUD && typeof window.PTBAL_CLOUD.getArchiveRecentDays === 'function')
    ? window.PTBAL_CLOUD.getArchiveRecentDays()
    : 14;

  const usingFullCloud = Array.isArray(laporanCloudRows);
  const sourceJos = usingFullCloud ? laporanCloudRows : (Array.isArray(state.jos) ? state.jos : []);

  const totalJo = sourceJos.length;
  const terkirim = sourceJos.filter(j => j.terkirim);
  const telat = sourceJos.filter(j => isLate(j));
  const totalBaik = sourceJos.reduce((s, j) => s + (Number(j.qty_baik_akhir) || 0), 0);
  const totalReject = sourceJos.reduce((s, j) => s + (Number(j.qty_reject_akhir) || 0), 0);
  const rejectRate = (totalBaik + totalReject) > 0 ? ((totalReject / (totalBaik + totalReject)) * 100).toFixed(2) : '0.00';

  const byArea = {};
  sourceJos.forEach(j => {
    const k = j.area || 'Lainnya';
    if (!byArea[k]) byArea[k] = { area: k, aktif: 0, selesai: 0, qtyAktif: 0, reject: 0 };
    if (j.terkirim) byArea[k].selesai++;
    else { byArea[k].aktif++; byArea[k].qtyAktif += (Number(j.qty_produksi) || 0); }
    byArea[k].reject += (Number(j.qty_reject_akhir) || 0);
  });

  const sumberInfo = usingFullCloud
    ? `Semua Data Cloud (${fmtNum(totalJo)} JO)`
    : `Memori Aktif: JO berjalan + terkirim ${recentDays} hari terakhir`;

  el.innerHTML = `
    <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px">
      <div>
        <h2 style="margin:0;font-size:18px;font-weight:800">Laporan Kinerja &amp; Ekspor ECOUNT</h2>
        <div class="jo-meta">Rekap kapasitas area, keterlambatan, tingkat reject, serta file siap impor GR2 ECOUNT.</div>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:8px">
        ${canFetchFull ? `
          <button type="button" class="btn" id="btnLapLoadCloud" ${laporanLoadingCloud ? 'disabled' : ''}>
            ${laporanLoadingCloud ? 'Memuat dari Cloud...' : (usingFullCloud ? 'Muat Ulang Cloud Penuh' : 'Hitung Semua Data Cloud')}
          </button>
        ` : ''}
        ${usingFullCloud ? `<button type="button" class="btn" id="btnLapUseRecent">Kembali ke ${recentDays} Hari</button>` : ''}
        <button type="button" class="btn" id="btnExpAllCsv">Unduh Rekap Semua JO (.csv)</button>
        <button type="button" class="btn btn-primary" id="btnExpGr2">Ekspor Goods Receipt II ECOUNT (.csv)</button>
      </div>
    </div>

    <div style="margin-bottom:14px;display:flex;align-items:center;gap:8px;flex-wrap:wrap">
      <span class="badge ${usingFullCloud ? 'b-ok' : 'b-info'}">Sumber Angka: ${esc(sumberInfo)}</span>
      ${!usingFullCloud && canFetchFull ? `<span class="jo-meta">Klik <strong>"Hitung Semua Data Cloud"</strong> jika ingin memasukkan arsip lama ke statistik layar ini.</span>` : ''}
    </div>

    <div class="kpi-grid">
      <div class="kpi-card"><div class="kpi-lbl">Total JO Terhitung</div><div class="kpi-val tnum">${fmtNum(totalJo)}</div></div>
      <div class="kpi-card"><div class="kpi-lbl">JO Selesai &amp; Terkirim</div><div class="kpi-val tnum" style="color:var(--ok-text)">${fmtNum(terkirim.length)}</div></div>
      <div class="kpi-card"><div class="kpi-lbl">JO Lewat Tanggal Kirim</div><div class="kpi-val tnum" style="color:var(--err-text)">${fmtNum(telat.length)}</div></div>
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
                  <td class="num">${fmtNum(a.aktif)}</td>
                  <td class="num">${fmtNum(a.qtyAktif)}</td>
                  <td class="num">${fmtNum(a.selesai)}</td>
                  <td class="num">${fmtNum(a.reject)}</td>
                </tr>
              `).join('') || '<tr><td colspan="5" style="text-align:center;padding:18px;color:var(--text-muted)">Belum ada data JO.</td></tr>'}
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
                  <td><strong>${esc(j.flight_no || '-')}</strong><div class="jo-meta tnum">${esc(j.job_order_no)}</div></td>
                  <td>${esc(j.customer_name || '-')}</td>
                  <td>${esc(j.mesin || '-')}</td>
                  <td class="tnum"><span class="badge b-err">${fmtDate(j.delivery_date)}</span></td>
                </tr>
              `).join('') || '<tr><td colspan="4" style="text-align:center;padding:18px;color:var(--ok-text);font-weight:700">Tidak ada JO terlambat saat ini.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  const btnLoadCloud = document.getElementById('btnLapLoadCloud');
  if (btnLoadCloud) {
    btnLoadCloud.onclick = async () => {
      laporanLoadingCloud = true;
      renderLaporan(el);
      const ds = await getFullJosDataset(false);
      laporanLoadingCloud = false;
      if (ds.fromCloud) showToast(`Statistik diperbarui dari ${fmtNum(ds.rows.length)} JO di Cloud.`);
      else showToast('Gagal memuat penuh dari Cloud.');
      renderLaporan(el);
    };
  }

  const btnUseRecent = document.getElementById('btnLapUseRecent');
  if (btnUseRecent) {
    btnUseRecent.onclick = () => {
      laporanCloudRows = null;
      renderLaporan(el);
    };
  }

  document.getElementById('btnExpAllCsv').onclick = exportAllJoCsv;
  document.getElementById('btnExpGr2').onclick = exportGr2Csv;
  el.querySelectorAll('[data-rep-jo]').forEach(tr => tr.onclick = () => showJoDetailModal(tr.dataset.repJo));
}