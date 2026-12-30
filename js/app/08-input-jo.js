'use strict';

// ============================================================
// 6. LAYAR INPUT JO (TABEL 10 KOLOM SERAGAM + SEARCH + FILTER MESIN)
// ============================================================

const EXCEL_SOURCE_MENU     = 'JO Status';
const EXCEL_TEMPLATE_NAME   = 'Input Jo - Produksi App';
const DEFAULT_MANUAL_STATUS = 'In Process PPIC';

// Pop-up Pengaturan Prioritas (P1–P4)
function openPrioritySettingsModal() {
  openModal(`
    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:14px">
      <h2 class="modal-title" style="margin:0">Pengaturan Prioritas</h2>
      <button class="btn btn-sm" id="btnClosePrioModal" type="button">Tutup</button>
    </div>

    <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 14px;background:var(--surface-2);border:1px solid var(--border);border-radius:12px;margin-bottom:14px">
      <div>
        <div style="font-size:13.5px;font-weight:700">Batas Waktu "Dekat"</div>
        <div style="font-size:12px;color:var(--text-muted)">JO impor otomatis masuk P2 jika ≤ batas ini, selain itu P4.</div>
      </div>
      <div style="display:flex;align-items:center;gap:6px;flex-shrink:0">
        <input type="number" id="inpModalPrioDays" class="input tnum" value="${state.priorityDays}" min="1" max="30" style="width:72px;text-align:center">
        <span style="font-size:12.5px;color:var(--text-muted)">hari</span>
      </div>
    </div>

    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:16px">
      <div style="display:flex;align-items:center;gap:8px;padding:9px 11px;border-radius:10px;border:1px solid var(--border)">
        <span class="badge b-p1">P1</span>
        <span style="font-size:12.5px;font-weight:600">Penting · Dekat</span>
      </div>
      <div style="display:flex;align-items:center;gap:8px;padding:9px 11px;border-radius:10px;border:1px solid var(--border)">
        <span class="badge b-p2">P2</span>
        <span style="font-size:12.5px;font-weight:600">Biasa · Dekat</span>
      </div>
      <div style="display:flex;align-items:center;gap:8px;padding:9px 11px;border-radius:10px;border:1px solid var(--border)">
        <span class="badge b-p3">P3</span>
        <span style="font-size:12.5px;font-weight:600">Penting · Jauh</span>
      </div>
      <div style="display:flex;align-items:center;gap:8px;padding:9px 11px;border-radius:10px;border:1px solid var(--border)">
        <span class="badge b-p4">P4</span>
        <span style="font-size:12.5px;font-weight:600">Biasa · Jauh</span>
      </div>
    </div>

    <div style="display:flex;justify-content:flex-end;gap:8px">
      <button class="btn" id="btnCancelPrioModal" type="button">Batal</button>
      <button class="btn btn-primary" id="btnSavePrioModal" type="button">Simpan</button>
    </div>
  `);

  document.getElementById('btnClosePrioModal').onclick = closeModal;
  document.getElementById('btnCancelPrioModal').onclick = closeModal;
  document.getElementById('btnSavePrioModal').onclick = () => {
    const val = parseInt(document.getElementById('inpModalPrioDays').value, 10);
    state.priorityDays = Math.min(30, Math.max(1, Number.isFinite(val) ? val : 7));
    saveState();
    closeModal();
    render();
    showToast(`Batas prioritas dekat diubah ke ≤ ${state.priorityDays} hari.`);
  };
}

// Pencocokan kata kunci pencarian pada 1 baris JO
function matchPreviewRow(x, rawQ) {
  const q = cleanStr(rawQ).toLowerCase();
  if (!q) return true;
  const hay = [
    x.job_order_no,
    x.flight_no,
    x.po_customer,
    x.customer_name,
    x.item_name,
    x.item_code,
    x.item_group,
    x.size_spec,
    x.spec_route,
    x.mesin,
    x.progress_ecount,
    x.factory_ecount,
    x.skipReason,
    x._st,
    x.belum_ada_mesin ? 'factory 00 belum ada mesin perlu pilih mesin' : '',
    x.flag_qty_anomali ? 'qty bom kurang dari so' : ''
  ].filter(Boolean).join(' ').toLowerCase();
  return hay.includes(q);
}

// Petunjuk otomatis jika JO yang dicari berada di kategori/tab lain
function buildCrossTabHint(pv, activeTab, rawQ) {
  const q = cleanStr(rawQ);
  if (!q || !pv) return '';

  const incomingRows = [
    ...pv.baru.map(x => ({ ...x, _st: 'BARU' })),
    ...pv.update.map(x => ({ ...x, _st: 'UPDATE' }))
  ];
  const kantorList   = pv.skip.filter(s => s.skipCategory === 'kantor');
  const errorList    = pv.skip.filter(s => s.skipCategory === 'error');
  const existingList = pv.skip.filter(s => s.skipCategory === 'existing');

  const sampleIds = (arr, withReason = false) => {
    const shown = arr.slice(0, 3).map(x => withReason ? `${x.job_order_no} (${x.skipReason})` : x.job_order_no);
    return esc(shown.join(', ')) + (arr.length > 3 ? ', ...' : '');
  };

  const parts = [];
  if (activeTab === 'ditolak') {
    const mKantor   = kantorList.filter(x => matchPreviewRow(x, q));
    const mExisting = existingList.filter(x => matchPreviewRow(x, q));
    const mMasuk    = incomingRows.filter(x => matchPreviewRow(x, q));

    if (mKantor.length) {
      parts.push(`<div><strong>${mKantor.length} JO cocok di KANTOR:</strong> memang sengaja tidak dimasukkan ke antrean (${sampleIds(mKantor)}).</div>`);
    }
    if (mExisting.length) {
      parts.push(`<div><strong>${mExisting.length} JO cocok dilewati (sudah ada di sistem):</strong> ${sampleIds(mExisting, true)}.</div>`);
    }
    if (mMasuk.length) {
      const shownMasuk = esc(mMasuk.slice(0, 3).map(x => `${x.job_order_no}${x.belum_ada_mesin ? ' · Perlu pilih mesin' : ''}`).join(', ')) + (mMasuk.length > 3 ? ', ...' : '');
      parts.push(`
        <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px">
          <span><strong>${mMasuk.length} JO cocok di JO Masuk:</strong> ${shownMasuk}.</span>
          <button class="btn btn-sm" type="button" data-jump-tab="masuk">Lihat di JO Masuk</button>
        </div>
      `);
    }
  } else {
    const mError    = errorList.filter(x => matchPreviewRow(x, q));
    const mKantor   = kantorList.filter(x => matchPreviewRow(x, q));
    const mExisting = existingList.filter(x => matchPreviewRow(x, q));

    if (mError.length) {
      parts.push(`
        <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px">
          <span><strong>${mError.length} JO cocok di Detail Ditolak (Error Input):</strong> ${sampleIds(mError, true)}.</span>
          <button class="btn btn-sm" type="button" data-jump-tab="ditolak">Lihat di Ditolak</button>
        </div>
      `);
    }
    if (mKantor.length) {
      parts.push(`<div><strong>${mKantor.length} JO cocok di KANTOR:</strong> memang sengaja tidak dimasukkan ke antrean (${sampleIds(mKantor)}).</div>`);
    }
    if (mExisting.length) {
      parts.push(`<div><strong>${mExisting.length} JO cocok dilewati (sudah ada di sistem):</strong> ${sampleIds(mExisting, true)}.</div>`);
    }
  }

  if (!parts.length) return '';
  return `
    <div style="display:grid;gap:6px;padding:10px 13px;border-radius:10px;background:var(--surface-2);border:1px solid var(--border);margin-bottom:12px;font-size:12.5px">
      ${parts.join('')}
    </div>
  `;
}

// Render baris tabel 10 kolom seragam untuk JO Masuk maupun JO Ditolak
function renderPreviewTableRows(rows, isRejected = false, hasQuery = false) {
  if (!rows.length) {
    const emptyText = hasQuery
      ? 'Tidak ada baris di tabel ini yang cocok dengan pencarian.'
      : (isRejected ? 'Tidak ada error input pada file ini.' : 'Tidak ada data yang cocok dengan filter ini.');
    return `<tr><td colspan="10" style="text-align:center;color:var(--text-muted);padding:18px">${emptyText}</td></tr>`;
  }

  return rows.map(x => {
    const hasDeliv = !x.delivery_missing && !!x.delivery_date;
    const prio = hasDeliv ? calcPriority(x, state.priorityDays) : '';
    const qtyVal = x.qty_produksi > 0 ? x.qty_produksi : (x.qty_so || 0);
    const isG2 = typeof isBlockedProgressStatus === 'function' && isBlockedProgressStatus(x.progress_ecount);

    const statusCell = isRejected
      ? `<span class="badge b-err">DITOLAK</span><div class="jo-meta" style="color:var(--err-text);margin-top:3px">${esc(x.skipReason || 'Error input')}</div>`
      : `<span class="badge ${x._st === 'BARU' ? 'b-ok' : 'b-info'}">${x._st}</span>`;

    const prioCell = prio
      ? `<span class="badge b-${prio.toLowerCase()}">${prio}</span>`
      : `<span style="color:var(--text-muted)">-</span>`;

    const custCell = x.customer_name
      ? `<strong>${esc(x.customer_name)}</strong>`
      : `<span style="color:var(--err-text);font-weight:700">Kosong</span>`;

    const qtyCell = qtyVal > 0
      ? `<strong>${fmtNum(qtyVal)}</strong>${(!isRejected && x.flag_qty_anomali) ? `<div class="jo-meta" style="color:var(--warn-text)">BOM &lt; SO (${fmtNum(x.qty_so)})</div>` : ''}`
      : `<span style="color:var(--err-text);font-weight:700">Kosong</span>`;

    const delivCell = hasDeliv
      ? fmtDate(x.delivery_date)
      : `<span style="color:var(--err-text);font-weight:700">Kosong</span>`;

    const progCell = isG2
      ? `<strong style="color:var(--err-text)">${esc(x.progress_ecount)}</strong>`
      : `<strong>${esc(x.progress_ecount || '-')}</strong>`;

    const machineNote = (!isRejected && x.belum_ada_mesin)
      ? `<div class="jo-meta" style="color:var(--warn-text);font-weight:600">Perlu pilih mesin</div>`
      : '';

    return `
      <tr>
        <td>${statusCell}</td>
        <td>${prioCell}</td>
        <td class="tnum">
          <strong>${esc(x.job_order_no)}</strong>
          <div class="jo-meta">${fmtDate(x.jo_date)}</div>
        </td>
        <td class="tnum">
          <strong>${esc(x.flight_no || '-')}</strong>
          <div class="jo-meta">${esc(x.po_customer || '-')}</div>
        </td>
        <td>${custCell}</td>
        <td>
          <strong>${esc(x.item_name || '-')}</strong>
          <div class="jo-meta">${esc(x.item_code || '-')} · ${esc(x.item_group || '-')} · ${esc(x.size_spec || '-')}</div>
        </td>
        <td style="font-size:12px;max-width:240px;color:var(--text-muted)">
          <div>${esc(x.spec_route || '-')}</div>
          ${Array.isArray(x.steps) && x.steps.length
            ? `<div class="jo-meta" style="margin-top:3px;font-weight:600;color:var(--text)">Rute: ${x.steps.map(s => esc(s.divisi)).join(' → ')}</div>`
            : ''}
        </td>
        <td class="num">${qtyCell}</td>
        <td class="tnum">${delivCell}</td>
        <td>
          ${progCell}
          <div class="jo-meta">${esc(x.mesin || '-')}</div>
          ${machineNote}
        </td>
      </tr>
    `;
  }).join('');
}

function renderInput(el) {
  const pv = state.importPreview;
  const showManual = !!state.showManualJoForm;
  const activeTab = state.previewTab === 'ditolak' ? 'ditolak' : 'masuk';
  const masukFilter = state.previewMasukFilter || 'semua';
  const query = state.previewQuery || '';

  const incomingRows = pv
    ? [...pv.baru.map(x => ({ ...x, _st: 'BARU' })), ...pv.update.map(x => ({ ...x, _st: 'UPDATE' }))]
    : [];
  const kantorList   = pv ? pv.skip.filter(s => s.skipCategory === 'kantor') : [];
  const errorList    = pv ? pv.skip.filter(s => s.skipCategory === 'error') : [];
  const existingList = pv ? pv.skip.filter(s => s.skipCategory === 'existing') : [];

  const needMachineCount = incomingRows.filter(x => x.belum_ada_mesin).length;
  const qtyAnomaliCount  = incomingRows.filter(x => x.flag_qty_anomali).length;
  const newMachines      = (pv && pv.cleanStats && Array.isArray(pv.cleanStats.newMachines)) ? pv.cleanStats.newMachines : [];

  const totalQtyMasuk = incomingRows.reduce((sum, x) => sum + (Number(x.qty_produksi) || 0), 0);
  const hasRejectInfo = pv ? (pv.skip.length > 0) : false;

  const getFilteredRows = (qText) => {
    if (activeTab === 'ditolak') {
      return errorList.filter(x => matchPreviewRow(x, qText));
    }
    let base = incomingRows;
    if (masukFilter === 'baru') base = base.filter(x => x._st === 'BARU');
    else if (masukFilter === 'update') base = base.filter(x => x._st === 'UPDATE');
    else if (masukFilter === 'perlu_mesin') base = base.filter(x => x.belum_ada_mesin);
    else if (masukFilter === 'qty_anomali') base = base.filter(x => x.flag_qty_anomali);
    return base.filter(x => matchPreviewRow(x, qText));
  };

  const baseCount = activeTab === 'ditolak' ? errorList.length : incomingRows.length;
  const visibleRows = getFilteredRows(query);
  const countText = `Menampilkan ${fmtNum(visibleRows.length)} dari ${fmtNum(baseCount)} JO`;
  const searchHintHtml = buildCrossTabHint(pv, activeTab, query);
  const showTable = activeTab === 'masuk' || errorList.length > 0 || cleanStr(query) !== '';

  el.innerHTML = `
    <div class="card" style="margin-bottom:16px">
      <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;margin-bottom:16px">
        <div>
          <h2 style="margin:0 0 3px;font-size:17px;font-weight:800;letter-spacing:-.01em">Import Excel</h2>
          <div style="font-size:12.5px;color:var(--text-muted)">
            ${esc(EXCEL_SOURCE_MENU)} · Template <strong>${esc(EXCEL_TEMPLATE_NAME)}</strong>
          </div>
        </div>

        <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center">
          <button class="btn btn-sm" id="btnOpenPrioModal" type="button" style="display:inline-flex;align-items:center;gap:6px">
            ${svgIcon('M4 21v-7 M4 10V3 M12 21v-9 M12 8V3 M20 21v-5 M20 12V3 M1 14h6 M9 8h6 M17 16h6', 14)}
            <span>Prioritas · ≤ ${state.priorityDays} hr</span>
          </button>
          <button class="btn btn-sm ${showManual ? 'btn-primary' : ''}" id="btnToggleManualJo" type="button" style="display:inline-flex;align-items:center;gap:6px">
            ${svgIcon(showManual ? 'M18 6L6 18 M6 6l12 12' : 'M12 5v14 M5 12h14', 14)}
            <span>${showManual ? 'Tutup Manual' : 'JO Manual'}</span>
          </button>
        </div>
      </div>

      <label class="dropzone" id="excelDropZone" for="fileExcelInput" style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;padding:34px 20px;text-align:center">
        <div style="color:var(--text-muted);margin-bottom:2px">
          ${svgIcon('M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4 M17 8l-5-5-5 5 M12 3v12', 24)}
        </div>
        <div style="font-weight:700;font-size:14.5px;color:var(--text)">Pilih atau tarik file Excel ke sini</div>
        <div style="font-size:12px;color:var(--text-muted)">Format .xlsx, .xls, atau .csv</div>
        <input type="file" id="fileExcelInput" accept=".xlsx,.xls,.csv,.tsv" style="display:none">
      </label>
    </div>

    ${pv ? `
      <div class="card" id="previewCardAnchor" style="margin-bottom:16px">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-bottom:14px">
          <div>
            <h2 style="margin:0 0 2px;font-size:16px;font-weight:800">
              ${activeTab === 'ditolak' ? 'Detail Ditolak' : 'Preview Impor'}
            </h2>
            <div style="font-size:12.5px;color:var(--text-muted)">
              ${activeTab === 'ditolak'
                ? 'Menampilkan data yang tidak masuk ke antrean produksi.'
                : 'Periksa data sebelum diterapkan ke antrean.'}
            </div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            ${activeTab === 'ditolak' ? `<button class="btn btn-sm" id="btnBackToMasukTop" type="button">← Kembali ke JO Masuk</button>` : ''}
            <button class="btn btn-sm" id="btnCancelBatch" type="button">Batal</button>
            <button class="btn btn-sm btn-primary" id="btnApplyBatch" type="button" ${incomingRows.length === 0 ? 'disabled' : ''}>
              Terapkan (${incomingRows.length} JO)
            </button>
          </div>
        </div>

        ${pv.fatalError ? `
          <div style="padding:11px 13px;background:var(--err-bg);color:var(--err-text);border-radius:10px;font-size:13px">
            ${esc(pv.fatalError)}
          </div>
        ` : `
          <div class="kpi-grid" style="margin-bottom:14px">
            <div class="kpi-card" id="btnTabMasukBaru" role="button" tabindex="0" style="cursor:pointer;${activeTab === 'masuk' && (masukFilter === 'baru' || masukFilter === 'semua') ? 'border-color:var(--accent)' : ''}">
              <div class="kpi-lbl">Baru</div>
              <div class="kpi-val tnum" style="color:var(--ok-text)">${pv.baru.length}</div>
            </div>
            <div class="kpi-card" id="btnTabMasukUpdate" role="button" tabindex="0" style="cursor:pointer;${activeTab === 'masuk' && masukFilter === 'update' ? 'border-color:var(--accent)' : ''}">
              <div class="kpi-lbl">Update</div>
              <div class="kpi-val tnum" style="color:var(--info-text)">${pv.update.length}</div>
            </div>
            <div class="kpi-card" id="btnShowRejected" ${hasRejectInfo ? `role="button" tabindex="0" style="cursor:pointer;${activeTab === 'ditolak' ? 'border-color:var(--accent)' : ''}"` : ''}>
              <div class="kpi-lbl">Ditolak</div>
              <div class="kpi-val tnum" style="color:${pv.skip.length ? 'var(--warn-text)' : 'var(--text-muted)'}">${pv.skip.length}</div>
              ${hasRejectInfo ? `<div class="kpi-sub" style="color:var(--accent);font-weight:600">${activeTab === 'ditolak' ? 'Sedang dilihat' : 'Klik untuk detail'}</div>` : ''}
            </div>
            <div class="kpi-card">
              <div class="kpi-lbl">Total Qty. SO</div>
              <div class="kpi-val tnum">${fmtNum(totalQtyMasuk)}</div>
            </div>
          </div>

          ${activeTab === 'ditolak' ? `
            ${kantorList.length ? `
              <div style="padding:10px 13px;border-radius:10px;background:var(--surface-2);border:1px solid var(--border);margin-bottom:10px;font-size:12.5px">
                <strong>${kantorList.length} JO dari KANTOR</strong> — memang sengaja tidak dimasukkan ke antrean produksi.
              </div>
            ` : ''}

            ${existingList.length ? `
              <div style="padding:10px 13px;border-radius:10px;background:var(--surface-2);border:1px solid var(--border);margin-bottom:10px;font-size:12.5px;color:var(--text-muted)">
                <strong style="color:var(--text)">${existingList.length} JO dilewati</strong> — sudah terkirim (anti-timpa) atau datanya belum berubah.
              </div>
            ` : ''}
          ` : (newMachines.length ? `
            <div style="padding:9px 13px;border-radius:10px;background:var(--surface-2);border:1px solid var(--border);margin-bottom:12px;font-size:12.5px;color:var(--text-muted)">
              <strong style="color:var(--text)">Mesin baru otomatis ditambahkan:</strong> ${esc(newMachines.join(', '))}.
            </div>
          ` : '')}

          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px">
            <div style="display:flex;align-items:center;gap:6px;flex:1 1 260px;max-width:460px">
              <input
                type="search"
                class="input"
                id="inpPreviewSearch"
                placeholder="Cari No. JO, Flight, P.O, Customer, Item, Mesin..."
                value="${esc(query)}"
                style="min-height:36px"
              >
              <button class="btn btn-sm" id="btnClearPreviewSearch" type="button" style="display:${cleanStr(query) ? 'inline-flex' : 'none'}">Reset</button>
            </div>

            <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px">
              ${activeTab === 'masuk' ? `
                <div class="chip-group">
                  <button class="chip ${masukFilter === 'semua' ? 'active' : ''}" type="button" data-pfilter="semua">Semua (${incomingRows.length})</button>
                  <button class="chip ${masukFilter === 'baru' ? 'active' : ''}" type="button" data-pfilter="baru">Baru (${pv.baru.length})</button>
                  <button class="chip ${masukFilter === 'update' ? 'active' : ''}" type="button" data-pfilter="update">Update (${pv.update.length})</button>
                  ${needMachineCount > 0 ? `<button class="chip ${masukFilter === 'perlu_mesin' ? 'active' : ''}" type="button" data-pfilter="perlu_mesin">Perlu Mesin (${needMachineCount})</button>` : ''}
                  ${qtyAnomaliCount > 0 ? `<button class="chip ${masukFilter === 'qty_anomali' ? 'active' : ''}" type="button" data-pfilter="qty_anomali">Qty BOM &lt; SO (${qtyAnomaliCount})</button>` : ''}
                </div>
              ` : ''}
              <span id="previewCountInfo" style="font-size:12px;color:var(--text-muted);font-weight:600">${countText}</span>
            </div>
          </div>

          <div id="previewSearchHint">${searchHintHtml}</div>

          ${showTable ? `
            <div class="table-wrap" style="box-shadow:none">
              <table>
                <thead>
                  <tr>
                    <th>Status</th>
                    <th>Prio</th>
                    <th>No. JO</th>
                    <th>Flight / P.O</th>
                    <th>Customer</th>
                    <th>Item &amp; Ukuran</th>
                    <th>Spec.</th>
                    <th class="num">Qty. SO</th>
                    <th>Delivery</th>
                    <th>Progress &amp; Mesin</th>
                  </tr>
                </thead>
                <tbody id="previewTbody">
                  ${renderPreviewTableRows(visibleRows, activeTab === 'ditolak', cleanStr(query) !== '')}
                </tbody>
              </table>
            </div>
          ` : `
            <div style="text-align:center;color:var(--text-muted);padding:16px;font-size:13px">
              Tidak ada baris error input pada file ini. Gunakan kotak pencarian di atas bila ingin mengecek nomor JO tertentu.
            </div>
          `}

          ${activeTab === 'ditolak' ? `
            <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-top:14px;padding-top:12px;border-top:1px solid var(--border)">
              <span id="previewFooterInfo" style="font-size:12.5px;color:var(--text-muted)">${countText}</span>
              <div style="display:flex;gap:8px;flex-wrap:wrap">
                <button class="btn btn-sm" id="btnScrollTopPreview" type="button">↑ Ke Atas</button>
                <button class="btn btn-sm btn-primary" id="btnBackToMasukBottom" type="button">← Kembali ke JO Masuk</button>
              </div>
            </div>
          ` : ''}
        `}
      </div>
    ` : ''}

    ${showManual ? `
      <div class="card" id="manualJoCard" style="margin-bottom:16px">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px">
          <h3 class="card-title" style="margin:0">JO Manual</h3>
          <button class="btn btn-sm" id="btnHideManualCard" type="button">Tutup</button>
        </div>
        <form id="formManualJo" style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
          <input class="input" id="mJoNo" name="jo" placeholder="No. JO" required>
          <input class="input" id="mFlight" name="flight" placeholder="Flight Number" required>
          <input class="input" id="mCust" name="cust" placeholder="Customer" required>
          <input class="input" id="mQty" name="qty" type="number" min="1" placeholder="Qty. SO" required>
          <input class="input" id="mPo" name="po" placeholder="P.O Customer (opsional)">
          <input class="input" id="mDeliv" name="deliv" type="date" value="${esc(addDaysIso(TODAY_ISO, 7))}" required>
          <input class="input" id="mSize" name="size" placeholder="Ukuran (mis. 20 X 70)">
          <input class="input" id="mGroup" name="group" placeholder="Item Group (mis. Woven Label)">
          <input class="input" id="mProg" name="prog" value="${esc(DEFAULT_MANUAL_STATUS)}" placeholder="Progress Status" required>
          <input class="input" id="mFac" name="fac" placeholder="Mesin (mis. MC.03 Woven)">
          <input class="input" name="tinta" list="daftarTinta" placeholder="Warna tinta (Hitam / Putih / warna lain, opsional)" style="grid-column:1/-1">
          <datalist id="daftarTinta"><option value="Hitam"><option value="Putih"></datalist>
          <input class="input" id="mSpec" name="spec" placeholder="Item & Rute (mis. HKGN 25X50 [WOVEN >> SONIC >> QC >> PACK])" style="grid-column:1/-1" required>
          <label style="display:flex;align-items:center;gap:7px;font-size:13px;font-weight:600;grid-column:1/-1">
            <input type="checkbox" name="penting"> Tandai Penting
          </label>
          <div style="grid-column:1/-1;display:flex;justify-content:flex-end">
            <button class="btn btn-primary" type="submit">Simpan JO</button>
          </div>
        </form>
      </div>
    ` : ''}
  `;

  document.getElementById('btnOpenPrioModal').onclick = openPrioritySettingsModal;

  const toggleManual = () => {
    state.showManualJoForm = !state.showManualJoForm;
    render();
  };
  document.getElementById('btnToggleManualJo').onclick = toggleManual;
  const btnHideManual = document.getElementById('btnHideManualCard');
  if (btnHideManual) btnHideManual.onclick = toggleManual;

  const scrollToPreview = () => {
    const anchor = document.getElementById('previewCardAnchor');
    if (anchor) anchor.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const goTab = (tabName, nextFilter = null, shouldScroll = false) => {
    state.previewTab = tabName;
    if (nextFilter !== null) state.previewMasukFilter = nextFilter;
    render();
    if (shouldScroll) scrollToPreview();
  };

  const bindJumpButtons = () => {
    el.querySelectorAll('[data-jump-tab]').forEach(btn => {
      btn.onclick = () => {
        const target = btn.dataset.jumpTab;
        goTab(target, target === 'masuk' ? 'semua' : null, true);
      };
    });
  };
  bindJumpButtons();

  // Navigasi kartu KPI (Baru, Update, Ditolak)
  const btnTabBaru = document.getElementById('btnTabMasukBaru');
  if (btnTabBaru) {
    btnTabBaru.onclick = () => {
      const nextF = (activeTab === 'masuk' && masukFilter === 'baru') ? 'semua' : 'baru';
      goTab('masuk', nextF);
    };
  }
  const btnTabUpdate = document.getElementById('btnTabMasukUpdate');
  if (btnTabUpdate) {
    btnTabUpdate.onclick = () => {
      const nextF = (activeTab === 'masuk' && masukFilter === 'update') ? 'semua' : 'update';
      goTab('masuk', nextF);
    };
  }
  const btnReject = document.getElementById('btnShowRejected');
  if (btnReject && hasRejectInfo) {
    const toggleReject = () => goTab(activeTab === 'ditolak' ? 'masuk' : 'ditolak');
    btnReject.onclick = toggleReject;
    btnReject.onkeydown = (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        toggleReject();
      }
    };
  }

  // Tombol Kembali (atas & bawah) dan tombol Ke Atas
  const btnBackTop = document.getElementById('btnBackToMasukTop');
  if (btnBackTop) btnBackTop.onclick = () => goTab('masuk');
  const btnBackBottom = document.getElementById('btnBackToMasukBottom');
  if (btnBackBottom) btnBackBottom.onclick = () => goTab('masuk', null, true);
  const btnScrollTop = document.getElementById('btnScrollTopPreview');
  if (btnScrollTop) btnScrollTop.onclick = scrollToPreview;

  // Chip filter pada tab JO Masuk (Semua, Baru, Update, Perlu Mesin, Qty BOM < SO)
  el.querySelectorAll('[data-pfilter]').forEach(chip => {
    chip.onclick = () => {
      state.previewMasukFilter = chip.dataset.pfilter;
      render();
    };
  });

  // Update isi tabel secara langsung saat mengetik (agar kursor search tidak hilang fokus)
  const searchInp = document.getElementById('inpPreviewSearch');
  const btnClearSearch = document.getElementById('btnClearPreviewSearch');
  const refreshSearchDom = () => {
    const qText = state.previewQuery || '';
    const rows = getFilteredRows(qText);
    const infoTxt = `Menampilkan ${fmtNum(rows.length)} dari ${fmtNum(baseCount)} JO`;

    const tbody = document.getElementById('previewTbody');
    if (tbody) tbody.innerHTML = renderPreviewTableRows(rows, activeTab === 'ditolak', cleanStr(qText) !== '');

    const infoEl = document.getElementById('previewCountInfo');
    if (infoEl) infoEl.textContent = infoTxt;
    const footerEl = document.getElementById('previewFooterInfo');
    if (footerEl) footerEl.textContent = infoTxt;

    const hintEl = document.getElementById('previewSearchHint');
    if (hintEl) {
      hintEl.innerHTML = buildCrossTabHint(pv, activeTab, qText);
      bindJumpButtons();
    }

    if (btnClearSearch) {
      btnClearSearch.style.display = cleanStr(qText) ? 'inline-flex' : 'none';
    }
  };

  if (searchInp) {
    searchInp.oninput = (e) => {
      state.previewQuery = e.target.value;
      refreshSearchDom();
    };
  }
  if (btnClearSearch) {
    btnClearSearch.onclick = () => {
      state.previewQuery = '';
      if (searchInp) {
        searchInp.value = '';
        searchInp.focus();
      }
      refreshSearchDom();
    };
  }

  async function handleExcelFile(file) {
    if (!file) return;
    try {
      let rows = [];
      let headerRowIdx = 0;
      if (/\.(csv|tsv|txt)$/i.test(file.name)) {
        const res = parseCsvTextSmart(await file.text());
        rows = res.rows;
        headerRowIdx = res.headerRowIdx;
      } else if (window.XLSX) {
        const buf = await file.arrayBuffer();
        const wb = XLSX.read(buf, { type: 'array', cellDates: true });
        const targetSheet = wb.SheetNames.find(n => /job\s*order/i.test(n)) || wb.SheetNames[0];
        const ws = wb.Sheets[targetSheet];
        const res = extractSheetRowsSmart(ws);
        rows = res.rows;
        headerRowIdx = res.headerRowIdx;
      } else {
        showToast('Library Excel belum siap. Gunakan .csv atau periksa koneksi internet.');
        return;
      }
      state.importPreview = buildImportPreview(rows, headerRowIdx);
      state.previewTab = 'masuk';
      state.previewMasukFilter = 'semua';
      state.previewQuery = '';
      render();
      const p = state.importPreview;
      if (!p.fatalError) {
        showToast(`${p.baru.length} baru, ${p.update.length} update, ${p.skip.length} ditolak.`);
      }
    } catch (err) {
      showToast('Gagal membaca file: ' + err.message);
    }
  }

  const fileInp = document.getElementById('fileExcelInput');
  if (fileInp) {
    fileInp.onchange = async (e) => {
      await handleExcelFile(e.target.files[0]);
      e.target.value = '';
    };
  }

  const dropZone = document.getElementById('excelDropZone');
  if (dropZone) {
    ['dragenter', 'dragover'].forEach(ev => {
      dropZone.addEventListener(ev, (e) => {
        e.preventDefault();
        dropZone.style.borderColor = 'var(--accent)';
        dropZone.style.background = 'var(--accent-soft)';
      });
    });
    ['dragleave', 'drop'].forEach(ev => {
      dropZone.addEventListener(ev, (e) => {
        e.preventDefault();
        dropZone.style.borderColor = '';
        dropZone.style.background = '';
      });
    });
    dropZone.addEventListener('drop', async (e) => {
      const file = e.dataTransfer?.files?.[0];
      if (file) await handleExcelFile(file);
    });
  }

  if (pv) {
    document.getElementById('btnCancelBatch').onclick = () => {
      state.importPreview = null;
      state.previewTab = 'masuk';
      state.previewMasukFilter = 'semua';
      state.previewQuery = '';
      render();
    };
    document.getElementById('btnApplyBatch').onclick = () => {
      if (!state.importPreview) return; // cegah klik ganda saat batch sudah diproses
      captureUndo();
      const addedMachines = [];
      let appliedBaru = 0;
      let skippedDup = 0;

      pv.baru.forEach(item => {
        // Cek ulang ke state.jos agar tidak dobel jika JO baru masuk saat preview terbuka
        if (state.jos.some(x => x.job_order_no === item.job_order_no)) {
          skippedDup++;
          return;
        }
        if (typeof ensureMachineExists === 'function' && ensureMachineExists(item.mesin, item.area)) {
          addedMachines.push(item.mesin);
        }
        state.jos.unshift(item);
        appliedBaru++;
      });

      let appliedUpdate = 0;
      let skippedLocked = 0;

      pv.update.forEach(u => {
        const t = state.jos.find(x => x.job_order_no === u.job_order_no);
        // Anti-Timpa: lewati jika JO sudah dihapus atau sudah terkirim saat preview terbuka
        if (!t || t.terkirim) {
          skippedLocked++;
          return;
        }

        // Anti-Timpa Scan: perbarui data Excel & Progress Status tanpa menyentuh progres scan
        t.qty_produksi = u.qty_produksi;
        t.qty_so = u.qty_so;
        t.qty_bom = u.qty_bom;
        t.flag_qty_anomali = !!u.flag_qty_anomali;
        t.delivery_date = u.delivery_date;
        t.progress_ecount = u.progress_ecount;
        if (u.flight_no) t.flight_no = u.flight_no;
        if (u.po_customer) t.po_customer = u.po_customer;
        if (u.customer_name) t.customer_name = u.customer_name;
        if (u.item_code) t.item_code = u.item_code;
        if (u.item_name) t.item_name = u.item_name;
        if (u.item_group) t.item_group = u.item_group;
        if (u.size_spec) t.size_spec = u.size_spec;
        if (u.spec_route) t.spec_route = u.spec_route;
        if (u.spec) t.spec = u.spec;
        if (u.factory_ecount) t.factory_ecount = u.factory_ecount;
        if (Array.isArray(u.items) && u.items.length) t.items = u.items;
        appliedUpdate++;
      });

      const extraParts = [];
      if (addedMachines.length) extraParts.push(`Mesin baru: ${[...new Set(addedMachines)].join(', ')}.`);
      if (skippedDup > 0) extraParts.push(`${skippedDup} JO dilewati karena sudah ada.`);
      if (skippedLocked > 0) extraParts.push(`${skippedLocked} JO tidak diupdate (sudah terkirim/dihapus).`);
      const extraMsg = extraParts.length ? ` ${extraParts.join(' ')}` : '';

      addLog('IMPOR_BATCH', '-', `Terapkan ${appliedBaru} JO baru & ${appliedUpdate} update (${EXCEL_SOURCE_MENU} — ${EXCEL_TEMPLATE_NAME}).${extraMsg}`);
      state.importPreview = null;
      state.previewTab = 'masuk';
      state.previewMasukFilter = 'semua';
      state.previewQuery = '';
      saveState();
      render();
      showToast(`Batch diterapkan (${appliedBaru} baru, ${appliedUpdate} update).${extraMsg}`, true);
    };
  }

  const formManual = document.getElementById('formManualJo');
  if (formManual) {
    formManual.onsubmit = (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const joNo = normalizeJoNo(fd.get('jo'));
      if (!joNo) {
        showToast('Nomor JO wajib diisi.');
        return;
      }
      if (state.jos.some(x => x.job_order_no === joNo)) {
        showToast(`Nomor JO ${joNo} sudah ada.`);
        return;
      }
      const cust = normalizeCustomerName(fd.get('cust'));
      if (!cust) {
        showToast('Nama Customer wajib diisi.');
        return;
      }
      if (typeof isKantorCustomer === 'function' && isKantorCustomer(cust)) {
        showToast('Customer KANTOR memang sengaja tidak dimasukkan.');
        return;
      }
      const progStatus = cleanStr(fd.get('prog')) || DEFAULT_MANUAL_STATUS;
      if (typeof isBlockedProgressStatus === 'function' && isBlockedProgressStatus(progStatus)) {
        showToast(`Progress Status sudah ${progStatus}.`);
        return;
      }
      const qty = parseInt(fd.get('qty'), 10) || 0;
      const deliv = parseDateCell(fd.get('deliv'));
      if (qty <= 0 || !deliv) {
        showToast('Qty. SO dan Delivery Date wajib diisi.');
        return;
      }

      const spec = cleanStr(fd.get('spec'));
      const sizeSpec = cleanStr(fd.get('size'));
      const itemGroup = cleanStr(fd.get('group'));
      const fac = cleanStr(fd.get('fac')) || 'Manual';
      const parsed = parseRouteFromSpec(spec, fac, itemGroup);
      const flight = normalizeFlightNo(fd.get('flight'));
      const po = cleanStr(fd.get('po')) || 'INTERNAL';
      const bracketMatch = spec.match(/\[([^\]]+)\]/);
      const specRoute = bracketMatch ? bracketMatch[1].trim() : (spec.includes('>>') ? spec : '');

      captureUndo();
      if (typeof ensureMachineExists === 'function') ensureMachineExists(parsed.mesin, parsed.areaProd);
      state.jos.unshift({
        job_order_no: joNo,
        flight_no: flight,
        po_customer: po,
        customer_name: cust,
        item_code: '',
        item_name: spec.split('[')[0].trim() || spec,
        spec_route: specRoute,
        spec,
        size_spec: sizeSpec,
        item_group: itemGroup,
        items: [{ code: '', name: spec.split('[')[0].trim() || spec, spec: specRoute, size: sizeSpec, qty }],
        qty_so: qty, qty_bom: qty, qty_produksi: qty,
        jo_date: TODAY_ISO,
        delivery_date: deliv,
        delivery_missing: false,
        penting: !!fd.get('penting'),
        tinta: PP.normTinta(fd.get('tinta')),
        manualPriority: '', manualPriorityReason: '',
        area: parsed.areaProd, mesin: parsed.mesin,
        factory_ecount: fac,
        progress_ecount: progStatus,
        readiness: parsed.needsReadinessCheck ? 'BELUM_DICEK' : 'SIAP',
        scheduled_today: !parsed.needsReadinessCheck, carry_over: false,
        gudang_diterima: false, terkirim: false,
        qty_baik_akhir: 0, qty_reject_akhir: 0,
        flag_qty_anomali: false, belum_ada_mesin: parsed.mesin.startsWith('00'),
        sumber_input: 'MANUAL',
        steps: parsed.steps
      });
      addLog('INPUT_MANUAL', joNo, `JO manual disimpan (${fmtNum(qty)} pcs, ${cust}, ${progStatus}).`);
      saveState();
      e.target.reset();
      state.showManualJoForm = false;
      render();
      showToast(`JO ${joNo} disimpan.`, true);
    };
  }
}