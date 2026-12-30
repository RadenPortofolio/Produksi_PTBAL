'use strict';


function renderKesiapan(el) {
  const active = state.jos.filter(j => !j.terkirim);
  const cntBelum = active.filter(j => j.readiness === 'BELUM_DICEK').length;
  const cntTahan = active.filter(j => j.readiness === 'TAHAN').length;
  const cntSiap  = active.filter(j => j.readiness === 'SIAP').length;

  let list = active.filter(j => j.readiness === state.siapTab);
  if (state.siapArea !== 'Semua') list = list.filter(j => j.area === state.siapArea);
  if (state.siapQuery.trim()) {
    const q = state.siapQuery.trim().toLowerCase();
    list = list.filter(j => [j.flight_no, j.job_order_no, j.customer_name, j.item_name].some(v => String(v||'').toLowerCase().includes(q)));
  }

  // Urutkan Telat -> P1-P4 -> Deadline terdekat
  list.sort((a,b) => {
    const la = isLate(a) ? 0 : 1, lb = isLate(b) ? 0 : 1;
    if (la !== lb) return la - lb;
    const pa = calcPriority(a, state.priorityDays), pb = calcPriority(b, state.priorityDays);
    if (pa !== pb) return pa.localeCompare(pb);
    return (a.delivery_date||'').localeCompare(b.delivery_date||'');
  });

  // Kelompokkan per Flight Number
  const groups = new Map();
  list.forEach(j => {
    const key = j.flight_no || 'TANPA-FLIGHT';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(j);
  });

  const canAct = ['master', 'ppic', 'produksi'].includes(state.role);

  el.innerHTML = `
    <div class="card" style="margin-bottom:14px;background:var(--bg-soft);border-color:var(--border-warm)">
      <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px">
        <div>
          <strong style="font-size:15px">Gerbang Kesiapan Material — Khusus Tim Produksi</strong>
          <div class="jo-meta">1 ketuk <strong>✓ SIAP</strong> langsung dorong JO ke Antrean Mesin. Jika bahan/plat/sampel kurang, tekan <strong>! TAHAN</strong> agar PPIC tahu alasannya &amp; JO cadangan naik otomatis.</div>
        </div>
        ${state.role === 'ppic' ? `<span class="badge b-info">Mode Bantu / Override PPIC</span>` : (canAct ? `<span class="badge b-ok">Wewenang Tim Produksi</span>` : `<span class="badge b-neu">Baca-Saja</span>`)}
    </div>

    <div class="toolbar">
      <div class="chip-group">
        <button class="chip ${state.siapTab==='BELUM_DICEK'?'active':''}" data-stab="BELUM_DICEK">Belum Dicek (${cntBelum})</button>
        <button class="chip ${state.siapTab==='TAHAN'?'active':''}" data-stab="TAHAN">Tahan (${cntTahan})</button>
        <button class="chip ${state.siapTab==='SIAP'?'active':''}" data-stab="SIAP">Siap Naik Mesin (${cntSiap})</button>
      </div>
      <div class="chip-group">
        ${['Semua','Flexo','Woven','Screen','DTF'].map(a => `<button class="chip ${state.siapArea===a?'active':''}" data-sarea="${a}">${a}</button>`).join('')}
      </div>
      <input class="input" id="siapSearch" placeholder="Cari 4 digit Flight / ekor JO..." value="${esc(state.siapQuery)}" style="min-width:210px;flex:1">
    </div>

    ${groups.size === 0 ? `<div class="empty-box"><strong>Tidak ada JO di kategori ini.</strong><div style="margin-top:4px;font-size:13px">Semua JO untuk filter ini sudah beres atau berada di tab lain.</div></div>` :
      [...groups.entries()].map(([flight, jos]) => `
        <div class="flight-group">
          <div class="fg-head">
            <div>
              <span class="fg-code tnum">${esc(flight)}</span>
              <span class="badge b-neu" style="margin-left:6px">${jos.length} JO</span>
              <span style="font-size:13px;color:var(--text-muted);margin-left:8px">${esc(jos[0].customer_name)}</span>
            </div>
            ${canAct && state.siapTab !== 'SIAP' && jos.length > 1 ? `
              <button class="btn btn-sm btn-ok" data-ready-flight="${esc(flight)}">✓ Siapkan 1 Flight (${jos.length} JO)</button>
            ` : ''}
          </div>
          <div class="fg-list">
            ${jos.map(j => {
              const pr = calcPriority(j, state.priorityDays);
              const reqs = getDynamicRequirements(j);
              return `<div class="fg-row">
                <div style="min-width:240px;flex:1">
                  <div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px">
                    <span class="badge b-${pr.toLowerCase()}">${pr}</span>
                    <strong class="tnum">${esc(j.job_order_no)}</strong>
                    <span class="badge b-neu">${esc(j.mesin)}</span>
                    <span class="badge ${isLate(j)?'b-err':'b-neu'} tnum">Kirim ${fmtDate(j.delivery_date)}</span>
                  </div>
                  <div style="font-size:13px;margin-top:4px">${esc(j.item_name)} · <strong class="tnum">${fmtNum(j.qty_produksi)} pcs</strong></div>
                  <div style="display:flex;flex-wrap:wrap;gap:5px;margin-top:6px">
                    <span style="font-size:11px;color:var(--text-muted);align-self:center">Syarat ${esc(j.area)}:</span>
                    ${reqs.map(r => `<span class="badge ${j.readiness==='SIAP'?'b-ok':'b-neu'}">${j.readiness==='SIAP'?'✓ ':''}${esc(r)}</span>`).join('')}
                  </div>
                  ${j.readiness === 'TAHAN' ? `
                    <div style="margin-top:6px;padding:6px 10px;border-radius:8px;background:var(--warn-bg);color:var(--warn-text);font-size:12px">
                      <strong>Alasan Ditahan:</strong> ${esc(j.hold_reason)} ${j.hold_note ? `— ${esc(j.hold_note)}` : ''}
                    </div>
                  ` : ''}
                </div>
                ${canAct ? `
                  <div style="display:flex;gap:8px;flex-wrap:wrap">
                    ${j.readiness !== 'SIAP' ? `<button class="btn btn-ok" data-ready-jo="${esc(j.job_order_no)}">✓ SIAP</button>` : ''}
                    ${j.readiness !== 'TAHAN' ? `<button class="btn btn-warn" data-hold-jo="${esc(j.job_order_no)}">! TAHAN</button>` : ''}
                    ${j.readiness === 'SIAP' ? `<button class="btn btn-sm" data-unready-jo="${esc(j.job_order_no)}">Kembalikan</button>` : ''}
                  </div>
                ` : ''}
              </div>`;
            }).join('')}
          </div>
        </div>
      `).join('')
    }
  `;

  el.querySelectorAll('[data-stab]').forEach(b => b.onclick = () => { state.siapTab = b.dataset.stab; render(); });
  el.querySelectorAll('[data-sarea]').forEach(b => b.onclick = () => { state.siapArea = b.dataset.sarea; render(); });
  const inp = document.getElementById('siapSearch');
  inp.oninput = () => { state.siapQuery = inp.value; render(); const x = document.getElementById('siapSearch'); x.focus(); x.setSelectionRange(x.value.length, x.value.length); };

  el.querySelectorAll('[data-ready-jo]').forEach(b => b.onclick = () => markJoReady([b.dataset.readyJo]));
  el.querySelectorAll('[data-ready-flight]').forEach(b => b.onclick = () => {
    const fl = b.dataset.readyFlight;
    const ids = state.jos.filter(j => !j.terkirim && j.flight_no === fl && j.readiness !== 'SIAP').map(j => j.job_order_no);
    markJoReady(ids, fl);
  });
  el.querySelectorAll('[data-hold-jo]').forEach(b => b.onclick = () => openHoldModal(b.dataset.holdJo));
  el.querySelectorAll('[data-unready-jo]').forEach(b => b.onclick = () => {
    const j = state.jos.find(x => x.job_order_no === b.dataset.unreadyJo);
    if (!j) return;
    captureUndo();
    j.readiness = 'BELUM_DICEK';
    addLog('BATAL SIAP', j.job_order_no, 'Dikembalikan ke Belum Dicek.');
    saveState(); render(); showToast(`${j.job_order_no} dikembalikan ke Belum Dicek.`, true);
  });
}

function markJoReady(joNos, flightLabel = '') {
  captureUndo();
  joNos.forEach(no => {
    const j = state.jos.find(x => x.job_order_no === no);
    if (j) {
      j.readiness = 'SIAP';
      j.hold_reason = '';
      j.hold_note = '';
      addLog('SIAP MATERIAL', j.job_order_no, `Syarat ${j.area} lengkap — masuk antrean ${j.mesin}.`);
    }
  });
  saveState(); render();
  showToast(flightLabel ? `Flight ${flightLabel} (${joNos.length} JO) SIAP masuk antrean.` : `${joNos[0]} SIAP naik mesin.`, true);
}

function openHoldModal(joNo) {
  const j = state.jos.find(x => x.job_order_no === joNo);
  if (!j) return;
  openModal(`
    <h2 class="modal-title">Tahan JO — ${esc(j.flight_no)} (-${getShortTail(j.job_order_no)})</h2>
    <div class="jo-meta" style="margin-bottom:12px">Pilih alasan agar PPIC langsung tahu kendalanya dan JO cadangan naik menggantikan di antrean ${esc(j.mesin)}.</div>
    <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:12px" id="holdReasonList">
      ${HOLD_REASONS.map((r, i) => `
        <label style="display:flex;align-items:center;gap:8px;padding:10px 12px;border:1px solid var(--border);border-radius:10px;cursor:pointer">
          <input type="radio" name="hreason" value="${esc(r)}" ${i===0?'checked':''}> <strong>${esc(r)}</strong>
        </label>
      `).join('')}
    </div>
    <textarea class="textarea" id="holdNoteInp" placeholder="Catatan tambahan (opsional, mis. kurang 2 roll pita 32mm)..."></textarea>
    <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px">
      <button class="btn" id="mCancelHold">Batal</button>
      <button class="btn btn-primary" id="mSaveHold">Simpan Status Tahan</button>
    </div>
  `);
  document.getElementById('mCancelHold').onclick = closeModal;
  document.getElementById('mSaveHold').onclick = () => {
    const chosen = document.querySelector('input[name="hreason"]:checked')?.value || HOLD_REASONS[0];
    const note = document.getElementById('holdNoteInp').value.trim();
    captureUndo();
    j.readiness = 'TAHAN';
    j.hold_reason = chosen;
    j.hold_note = note;
    j.scheduled_today = false;
    addLog('TAHAN MATERIAL', j.job_order_no, `${chosen}${note ? ' — ' + note : ''}`);
    saveState(); closeModal(); render();
    showToast(`${j.job_order_no} ditahan (${chosen}). JO cadangan siap naik.`, true);
  };
}

// ============================================================
// 8. LAYAR 4: ANTREAN MESIN & PENJADWALAN (PPIC / MASTER)
// ============================================================

function renderAntrean(el) {
  const canEditSchedule = ['master', 'ppic'].includes(state.role);
  // Hanya JO yang tahap cetaknya belum selesai
  const active = state.jos.filter(j => !j.terkirim && (j.steps || []).some(s => s.divisi === 'Produksi' && s.status !== 'SELESAI'));
  const areaJo = j => /dtf/i.test(`${j.area || ''} ${j.mesin || ''}`) ? 'DTF' : PP.detectArea(j);
  const semuaMesin = PP.daftarMesin();
  const areas = [...new Set(semuaMesin.map(m => m.area))].filter(a => a !== 'Hot Cut & Fold' && a !== 'Ultra Sonic');
  const area = areas.includes(state.antreanArea) ? state.antreanArea : 'Semua';
  const mesinArea = semuaMesin.filter(m => m.area === area);
  const mObj = mesinArea.find(m => m.id === state.antreanMachine) || null;
  const pakaiTinta = area === 'Semua' || PP.TINTA_AREAS.includes(area);
  const fTinta = pakaiTinta ? (state.antreanTinta || 'SEMUA') : 'SEMUA';
  const diArea = active.filter(j => area === 'Semua' || areaJo(j) === area);
  const diMesin = diArea.filter(j => !mObj || PP.idMesinJo(j) === mObj.id);
  const katTinta = j => PP.pakaiTinta(j) ? PP.kategoriTinta(PP.tintaJo(j)) : '';
  const cntTinta = k => diMesin.filter(j => k === 'SEMUA' || katTinta(j) === k).length;

  const list = diMesin.filter(j => fTinta === 'SEMUA' || katTinta(j) === fTinta).sort((a,b) => {
    // Auto-promosi: SIAP selalu di atas BELUM/TAHAN
    const ra = a.readiness === 'SIAP' ? 0 : 1, rb = b.readiness === 'SIAP' ? 0 : 1;
    if (ra !== rb) return ra - rb;
    const la = isLate(a) ? 0 : 1, lb = isLate(b) ? 0 : 1;
    if (la !== lb) return la - lb;
    const pa = calcPriority(a, state.priorityDays), pb = calcPriority(b, state.priorityDays);
    if (pa !== pb) return pa.localeCompare(pb);
    return (a.delivery_date||'').localeCompare(b.delivery_date||'');
  });

  const effCap = mObj ? Math.round(mObj.capShift * (mObj.hadirOp / Math.max(1, mObj.stdOp))) : 0;
  const totalQty = diMesin.reduce((a,b) => a + b.qty_produksi, 0);
  const schedQty = diMesin.filter(j => j.scheduled_today).reduce((a,b) => a + b.qty_produksi, 0);
  const estDays = effCap > 0 ? +(totalQty / effCap).toFixed(1) : 99;
  const loadStatus = estDays <= 8 ? ['Longgar','b-ok'] : (estDays <= 14 ? ['Padat','b-warn'] : ['Kelebihan','b-err']);
  const overloadToday = schedQty > effCap;

  const selKeys = Object.keys(state.antreanSelected).filter(k => state.antreanSelected[k] && list.some(j => j.job_order_no === k));

  el.innerHTML = `
    <div class="toolbar">
      <div class="chip-group" aria-label="Filter area">
        ${['Semua', ...areas].map(x => `<button class="chip ${x===area?'active':''}" data-ant-area="${esc(x)}">${x==='Semua'?'Semua area':esc(x)} (${active.filter(j => x==='Semua' || areaJo(j)===x).length})</button>`).join('')}
      </div>
      <button class="btn btn-sm" id="btnAturMesin" style="margin-left:auto">${canEditSchedule ? 'Pengaturan Mesin' : 'Lihat Status Mesin'}</button>
    </div>
    ${area !== 'Semua' ? `
      <div class="chip-group" style="margin-bottom:12px" aria-label="Filter mesin">
        <button class="chip ${mObj?'':'active'}" data-mach="SEMUA">Semua mesin</button>
        ${mesinArea.map(m => `<button class="chip ${mObj && m.id===mObj.id?'active':''} ${m.aktif?'':'tn-off'}" data-mach="${esc(m.id)}" title="${esc(m.label)}">${esc(m.id)} (${diArea.filter(j => PP.idMesinJo(j) === m.id).length})${m.tinta ? ` · ${esc(m.tinta)}` : ''}${m.aktif ? '' : ' · nonaktif'}</button>`).join('')}
      </div>` : ''}
    ${pakaiTinta ? `
      <div class="chip-group" style="margin-bottom:14px" aria-label="Sortir tinta">
        <strong style="font-size:13px;align-self:center">Tinta:</strong>
        ${[['SEMUA','Semua'],['HITAM','Hitam'],['PUTIH','Putih'],['LAIN','Warna lainnya'],['BELUM','Tidak Ada Tinta']].map(([k,l]) => `<button class="chip ${fTinta===k?'active':''}" data-ant-tinta="${k}">${l} (${cntTinta(k)})</button>`).join('')}
      </div>` : ''}
    ${pakaiTinta && fTinta !== 'BELUM' && cntTinta('BELUM') > 0 ? `
      <div class="tn-info" style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px">
        <span>Ada <strong>${cntTinta('BELUM')} JO</strong> yang tintanya tidak terdeteksi otomatis dari nama item.</span>
        <button type="button" class="btn btn-sm" data-ant-tinta="BELUM">Lihat Daftar Tidak Ada Tinta</button>
      </div>` : ''}
    ${fTinta === 'BELUM' ? `
      <div class="tn-info">
        Daftar JO area cetak tanpa kata kunci <strong>Hitam/Black</strong> atau <strong>Putih/White</strong> pada nama itemnya. Biarkan kosong jika tidak perlu, atau pilih warna bila memakai tinta khusus.
      </div>` : ''}
    ${['HITAM','PUTIH','LAIN'].includes(fTinta) ? (() => {
      const cocok = semuaMesin.filter(m => m.aktif && PP.TINTA_AREAS.includes(m.area) && (area === 'Semua' || m.area === area) && PP.kategoriTinta(m.tinta) === fTinta);
      return `<div class="tn-info">Mesin aktif dengan tinta ini: <strong>${cocok.length ? cocok.map(m => esc(m.id) + (fTinta === 'LAIN' ? ` (${esc(m.tinta)})` : '')).join(', ') : 'belum ada. Atur dulu di Pengaturan Mesin.'}</strong></div>`;
    })() : ''}

    ${mObj ? `
    <div class="kpi-grid">
      <div class="card">
        <div class="kpi-lbl">Beban Mesin (${esc(mObj.id)})</div>
        <div class="kpi-val tnum">${estDays} <span style="font-size:14px;font-weight:700">hari</span></div>
        <span class="badge ${loadStatus[1]}">${loadStatus[0]}</span>
      </div>
      <div class="card">
        <div class="kpi-lbl">Operator Hadir Hari Ini</div>
        <div style="display:flex;align-items:center;gap:8px;margin-top:6px">
          ${canEditSchedule ? `<button class="btn btn-sm" id="btnOpMinus">-</button>` : ''}
          <strong class="tnum" style="font-size:20px">${mObj.hadirOp} / ${mObj.stdOp}</strong>
          ${canEditSchedule ? `<button class="btn btn-sm" id="btnOpPlus">+</button>` : '<span class="badge b-neu">Baca-Saja</span>'}
        </div>
        <div class="kpi-sub">Kapasitas efektif: <strong class="tnum">${fmtNum(effCap)} pcs/shift</strong></div>
      </div>
      <div class="card" style="${overloadToday ? 'border-color:#EF4444;background:var(--err-bg)' : ''}">
        <div class="kpi-lbl">Dijadwalkan Hari Ini</div>
        <div class="kpi-val tnum" style="font-size:22px">${fmtNum(schedQty)} pcs</div>
        <div class="kpi-sub">${overloadToday ? '<strong style="color:var(--err-text)">OVERLOAD — geser JO!</strong>' : `Sisa kapasitas ${fmtNum(Math.max(0, effCap - schedQty))} pcs`}</div>
      </div>
    </div>` : ''}

    <div class="table-wrap">
      <table>
        <thead><tr>
          ${canEditSchedule ? `<th style="width:36px"><input type="checkbox" id="chkAllAntrean" ${selKeys.length && selKeys.length===list.length ? 'checked' : ''}></th>` : ''}
          <th>Urutan</th><th>Flight / No. JO</th><th>Tinta</th><th>Mesin</th><th>Prioritas</th><th>Customer &amp; Item</th>
          <th class="num">Qty</th><th>Tgl Kirim</th><th>Kesiapan</th><th>Jadwal</th>
        </tr></thead>
        <tbody>
          ${list.length === 0 ? `<tr><td colspan="${canEditSchedule ? 11 : 10}" style="text-align:center;padding:24px;color:var(--text-muted)">Tidak ada JO untuk pilihan ini.</td></tr>` :
            list.map((j, idx) => {
              const pr = calcPriority(j, state.priorityDays);
              const checked = !!state.antreanSelected[j.job_order_no];
              // --- PERUBAHAN 1: Baca tinta otomatis dari nama item ---
              const tintaAktif = PP.tintaJo(j);
              const isAutoTinta = !PP.normTinta(j.tinta) && !!tintaAktif;
              return `<tr>
                ${canEditSchedule ? `<td><input type="checkbox" data-chk-jo="${esc(j.job_order_no)}" ${checked?'checked':''}></td>` : ''}
                <td class="tnum"><strong>#${idx+1}</strong></td>
                <td><strong>${esc(j.flight_no)}</strong><div class="jo-meta tnum">${esc(j.job_order_no)}</div></td>
                <!-- --- PERUBAHAN 2: Kolom Tinta memakai tintaAktif + badge Auto --- -->
                <td>${!PP.pakaiTinta(j) ? '<span class="jo-meta">Tanpa tinta</span>' : canEditSchedule ? `
                  <div style="display:flex;align-items:center;gap:5px">
                    <select class="select tn-sel" data-tinta-jo="${esc(j.job_order_no)}" aria-label="Tinta ${esc(j.job_order_no)}">
                      <option value="" ${!tintaAktif ? 'selected' : ''}>Tidak ada tinta</option>
                      ${[...new Set(['Hitam', 'Putih', tintaAktif].filter(Boolean))].map(t => `<option value="${esc(t)}" ${tintaAktif===t?'selected':''}>${esc(t)}</option>`).join('')}
                      <option value="__LAIN">Warna lainnya...</option>
                    </select>
                    ${isAutoTinta ? `<span class="badge b-neu" title="Terdeteksi otomatis dari nama item">Auto</span>` : ''}
                  </div>` : `${PP.tintaBadge(tintaAktif)}${isAutoTinta ? ' <span class="jo-meta">(Auto)</span>' : ''}`}</td>
                <td style="white-space:nowrap">${PP.idMesinJo(j).startsWith('00') ? '<span class="badge b-warn">Belum diatur</span>' : `<strong>${esc(PP.idMesinJo(j))}</strong>${PP.infoMesin(PP.idMesinJo(j)).aktif ? '' : '<div class="tn-warn">mesin nonaktif</div>'}`}</td>
                <td><span class="badge b-${pr.toLowerCase()}">${pr}</span> ${j.manualPriority?'<span class="badge b-neu">Manual</span>':''}</td>
                <td><strong>${esc(j.customer_name)}</strong><div class="jo-meta">${esc(j.item_name)}</div></td>
                <td class="num">${fmtNum(j.qty_produksi)}</td>
                <td class="tnum">${fmtDate(j.delivery_date)} ${isLate(j)?'<span class="badge b-err">Telat</span>':''}</td>
                <td>${j.readiness==='SIAP'?'<span class="badge b-ok">✓ Siap</span>':(j.readiness==='TAHAN'?`<span class="badge b-warn">Tahan: ${esc(j.hold_reason)}</span>`:'<span class="badge b-neu">Belum Dicek</span>')}</td>
                <td>${j.scheduled_today ? '<span class="badge b-info">Hari Ini</span>' : '<span class="jo-meta">Cadangan</span>'}</td>
              </tr>`;
            }).join('')
          }
        </tbody>
      </table>
    </div>

    ${canEditSchedule && selKeys.length > 0 ? `
      <div class="bulk-bar">
        <strong>${selKeys.length} JO dipilih</strong>
        <div style="display:flex;flex-wrap:wrap;gap:8px">
          <button class="btn btn-sm btn-primary" id="btnBulkMove">Atur ke Mesin</button>
          <button class="btn btn-sm" id="btnBulkTinta">Isi Tinta</button>
          <button class="btn btn-sm" id="btnBulkToday">Masuk Jadwal Hari Ini</button>
          <button class="btn btn-sm" id="btnBulkPrio">Ubah Prioritas (Alasan)</button>
          <button class="btn btn-sm" id="btnBulkClear">Batal Pilih</button>
        </div>
      </div>
    ` : ''}
  `;

  document.getElementById('btnAturMesin').onclick = () => PP.bukaPengaturanMesin(area);
  el.querySelectorAll('[data-ant-area]').forEach(b => b.onclick = () => { state.antreanArea = b.dataset.antArea; state.antreanMachine = 'SEMUA'; state.antreanSelected = {}; render(); });
  el.querySelectorAll('[data-ant-tinta]').forEach(b => b.onclick = () => { state.antreanTinta = b.dataset.antTinta; state.antreanSelected = {}; render(); });
  el.querySelectorAll('[data-tinta-jo]').forEach(s => s.onchange = () => {
    if (s.value === '__LAIN') PP.bukaIsiTinta([s.dataset.tintaJo], 'LAIN'); else PP.isiTinta([s.dataset.tintaJo], s.value);
  });
  el.querySelectorAll('[data-mach]').forEach(b => b.onclick = () => { state.antreanMachine = b.dataset.mach; state.antreanSelected = {}; render(); });
  const bOpMin = document.getElementById('btnOpMinus');
  const bOpPls = document.getElementById('btnOpPlus');
  if (bOpMin) bOpMin.onclick = () => { PP.ubahMesin(mObj.id, { hadirOp: Math.max(0, mObj.hadirOp - 1) }); saveState(); render(); };
  if (bOpPls) bOpPls.onclick = () => { PP.ubahMesin(mObj.id, { hadirOp: Math.min(mObj.stdOp + 2, mObj.hadirOp + 1) }); saveState(); render(); };

  const chkAll = document.getElementById('chkAllAntrean');
  if (chkAll) chkAll.onchange = () => {
    list.forEach(j => state.antreanSelected[j.job_order_no] = chkAll.checked);
    render();
  };
  el.querySelectorAll('[data-chk-jo]').forEach(c => c.onchange = () => {
    state.antreanSelected[c.dataset.chkJo] = c.checked; render();
  });

  if (canEditSchedule && selKeys.length > 0) {
    document.getElementById('btnBulkClear').onclick = () => { state.antreanSelected = {}; render(); };
    document.getElementById('btnBulkToday').onclick = () => {
      captureUndo();
      let blocked = 0;
      selKeys.forEach(k => {
        const j = state.jos.find(x => x.job_order_no === k);
        if (!j) return;
        if (j.readiness !== 'SIAP') { blocked++; return; }
        j.scheduled_today = true;
        addLog('JADWAL HARI INI', j.job_order_no, `Ditetapkan masuk jadwal hari ini di ${j.mesin}.`);
      });
      state.antreanSelected = {}; saveState(); render();
      showToast(blocked ? `${selKeys.length - blocked} JO dijadwalkan; ${blocked} JO dilewati karena belum Siap Material.` : `${selKeys.length} JO masuk jadwal hari ini.`, true);
    };
    document.getElementById('btnBulkMove').onclick = () => PP.bukaAturKeMesin(selKeys);
    document.getElementById('btnBulkTinta').onclick = () => PP.bukaIsiTinta(selKeys);
    document.getElementById('btnBulkPrio').onclick = () => {
      openModal(`
        <h2 class="modal-title">Ubah Prioritas (${selKeys.length} JO)</h2>
        <div style="margin:10px 0;display:flex;flex-direction:column;gap:10px">
          <select class="select" id="selNewPrio">
            <option value="P1">P1 — Kritis (Kerjakan Sekarang)</option>
            <option value="P2">P2 — Dekat</option>
            <option value="P3">P3 — Penting</option>
            <option value="P4">P4 — Biasa</option>
          </select>
          <textarea class="textarea" id="inpPrioReason" placeholder="Alasan wajib (mis. permintaan ekspor maju oleh buyer)..."></textarea>
        </div>
        <div style="display:flex;justify-content:flex-end;gap:8px">
          <button class="btn" id="mCancelPr">Batal</button>
          <button class="btn btn-primary" id="mSavePr">Simpan Prioritas</button>
        </div>
      `);
      document.getElementById('mCancelPr').onclick = closeModal;
      document.getElementById('mSavePr').onclick = () => {
        const pr = document.getElementById('selNewPrio').value;
        const reason = document.getElementById('inpPrioReason').value.trim();
        if (!reason) { showToast('Alasan perubahan prioritas wajib diisi.'); return; }
        captureUndo();
        selKeys.forEach(k => {
          const j = state.jos.find(x => x.job_order_no === k);
          if (j) {
            j.manualPriority = pr;
            j.manualPriorityReason = reason;
            addLog('UBAH PRIORITAS', j.job_order_no, `Diubah ke ${pr} — Alasan: ${reason}`);
          }
        });
        state.antreanSelected = {}; saveState(); closeModal(); render();
        showToast(`Prioritas ${selKeys.length} JO diubah ke ${pr}.`, true);
      };
    };
  }
}
