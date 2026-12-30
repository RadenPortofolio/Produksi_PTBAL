'use strict';

// ============================================================
// 12. PAPAN PRODUKSI UTAMA (7 KOLOM + FILTER + LIHAT LAINNYA)
// ============================================================

(function initPapanUtama() {
  const PP = (window.PP = window.PP || {});

  window.renderPapan = function renderPapan(el) {
    if (!state.ppView) state.ppView = 'BOARD';
    if (!state.ppFilter) state.ppFilter = 'ALL';
    if (typeof state.ppQuery !== 'string') state.ppQuery = '';
    if (!state.ppArea) state.ppArea = 'Flexo';
    if (!state.ppMachine) state.ppMachine = 'Mesin 1';
    if (!state.ppExpandedCols || typeof state.ppExpandedCols !== 'object') state.ppExpandedCols = {};

    const allJos = Array.isArray(state.jos) ? state.jos : [];
    const activeJos = allJos.filter(j => !j.terkirim);
    const belumSiapCount = activeJos.filter(j => j.readiness !== 'SIAP').length;
    const readyJos = activeJos.filter(j => j.readiness === 'SIAP');

    if (state.ppView === 'DETAIL') {
      PP.renderDetailMesin(el, readyJos);
    } else {
      renderBoardUtama(el, readyJos, belumSiapCount);
    }
  };

  function renderBoardUtama(el, readyJos, belumSiapCount) {
    const kap = PP.config.kapasitasJam || 6;
    const shiftInfo = PP.SHIFTS[PP.config.shiftAktif || 1];
    const q = state.ppQuery.trim().toLowerCase();

    const cocok = jo => {
      if (q) {
        const hay = `${jo.flight_no} ${jo.job_order_no} ${jo.customer_name} ${jo.item_name} ${jo.size_spec} ${jo.spec_route} ${jo.mesin}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (state.ppFilter === 'TELAT') return PP.safeLate(jo);
      if (state.ppFilter === 'BERHENTI') return PP.isStoppedJo(jo);
      if (['P1','P2','P3','P4'].includes(state.ppFilter)) return PP.safePrio(jo) === state.ppFilter;
      return true;
    };

    const filteredJos = readyJos.filter(cocok);
    const machineMap = PP.buildMachineData(readyJos);

    const p1Count = readyJos.filter(j => PP.safePrio(j) === 'P1').length;
    const lateCount = readyJos.filter(PP.safeLate).length;
    let stoppedM = 0, totalM = 0, usedHours = 0;
    PP.AREAS.forEach(a => a.machines.forEach(m => {
      totalM++;
      const d = machineMap[`${a.id}::${m}`];
      if (d.stopped) stoppedM++;
      usedHours += Math.min(d.totalJam, kap);
    }));
    const utilPct = Math.round((usedHours / (totalM * kap)) * 100);
    const screenJalur = PP.config.areas['Screen Print'].jalur;

    const renderJoCol = (no, title, sub, stageKey) => {
      const list = filteredJos
        .filter(j => PP.getStage(j) === stageKey)
        .sort((a, b) => PP.safePrio(a).localeCompare(PP.safePrio(b)) || String(a.delivery_date || '').localeCompare(String(b.delivery_date || '')));

      const isExpanded = !!state.ppExpandedCols[stageKey];
      const hasOverflow = list.length > PP.MAX_CARDS_PER_COL;
      const visibleList = (hasOverflow && !isExpanded) ? list.slice(0, PP.MAX_CARDS_PER_COL) : list;
      const hiddenCount = list.length - visibleList.length;

      const cards = visibleList.length ? visibleList.map(j => {
        const p = PP.safePrio(j);
        const dur = PP.hitungDurasiJo(j);
        const late = PP.safeLate(j);
        const routeTxt = PP.getRouteLabel(j);
        const widthSpec = j.size_spec || dur.specTeks || '-';

        return `
          <div class="pp-card bl-${p}" data-pp-jo="${PP.safeEsc(j.job_order_no)}">
            <div class="pp-c-top">
              <span class="pp-c-flight pp-trunc" title="Flight: ${PP.safeEsc(j.flight_no || '-')}">${PP.safeEsc(j.flight_no || 'TANPA FLIGHT')}</span>
              <span class="pp-p pp-${p}">${p}</span>
            </div>
            <div class="pp-c-jo pp-trunc pp-tnum" title="No. JO: ${PP.safeEsc(j.job_order_no)}">${PP.safeEsc(j.job_order_no)}</div>
            <div class="pp-c-cu pp-trunc" title="${PP.safeEsc(j.customer_name || '-')}">${PP.safeEsc(j.customer_name || '-')}</div>

            <div class="pp-c-grid">
              <div class="pp-c-kv">
                <span class="pp-c-k">Width Spec</span>
                <span class="pp-c-v pp-trunc pp-tnum" title="${PP.safeEsc(widthSpec)}">${PP.safeEsc(widthSpec)}</span>
              </div>
              <div class="pp-c-kv">
                <span class="pp-c-k">Qty</span>
                <span class="pp-c-v pp-trunc pp-tnum">${PP.safeNum(j.qty_produksi)} pcs</span>
              </div>
              <div class="pp-c-kv">
                <span class="pp-c-k">Waktu Prod.</span>
                <span class="pp-c-v dur pp-trunc pp-tnum" title="${PP.safeEsc(dur.labelSingkat)}">${PP.safeEsc(dur.labelSingkat)}</span>
              </div>
              <div class="pp-c-kv">
                <span class="pp-c-k">Tenggat</span>
                <span class="pp-c-v ${late ? 'late' : ''} pp-trunc pp-tnum">${PP.safeDate(j.delivery_date)}</span>
              </div>
            </div>

            <div class="pp-c-route pp-clamp-2" title="${PP.safeEsc(routeTxt)}">${PP.safeEsc(routeTxt)}</div>
          </div>`;
      }).join('') : `<div class="pp-empty">Kosong</div>`;

      const toggleBtn = hasOverflow ? `
        <button type="button" class="pp-more-btn" data-pp-expand="${stageKey}">
          ${isExpanded ? 'Tampilkan lebih sedikit ▴' : `Lihat ${hiddenCount} lainnya ▾`}
        </button>` : '';

      return `
        <div class="pp-col-jo">
          <div class="pp-col-head">
            <span class="pp-col-title">${no}. ${title}</span>
            <span class="pp-col-cnt pp-tnum">${list.length}</span>
          </div>
          <div class="pp-col-sub">${sub}</div>
          ${cards}
          ${toggleBtn}
        </div>`;
    };

    const renderAreaCol = area => {
      let jalan = 0, berhenti = 0, totalJo = 0;

      // Hitung ringkasan dari semua mesin di area ini dulu
      area.machines.forEach(m => {
        const d = machineMap[`${area.id}::${m}`];
        const mState = d.stopped ? 'berhenti' : (d.running ? 'jalan' : 'kosong');
        if (mState === 'jalan') jalan++;
        if (mState === 'berhenti') berhenti++;
        totalJo += (d.running ? 1 : 0) + d.queue.length;
      });

      // Batasi jumlah kotak mesin agar papan tidak memanjang ke bawah
      const mKey = `AREA_${area.id}`;
      const maxM = PP.MAX_MACHINES_PER_COL || 6;
      const isExpandedM = !!state.ppExpandedCols[mKey];
      const hasOverflowM = area.machines.length > maxM;
      const visibleMachines = (hasOverflowM && !isExpandedM) ? area.machines.slice(0, maxM) : area.machines;
      const hiddenMachines = area.machines.length - visibleMachines.length;

      const tiles = visibleMachines.map(m => {
        const d = machineMap[`${area.id}::${m}`];
        const mState = d.stopped ? 'berhenti' : (d.running ? 'jalan' : 'kosong');

        const over = d.totalJam > kap;
        const pct = Math.min(100, Math.round((d.totalJam / kap) * 100));
        const barCol = over ? '#D3111F' : (d.totalJam / kap > 0.85 ? '#EA580C' : '#B50E1B');
        const runJo = d.running ? d.running.jo : null;
        const runP = runJo ? PP.safePrio(runJo) : '';
        const runLabel = runJo ? (runJo.job_order_no || runJo.flight_no) : 'Kosong';
        const runTitle = runJo ? `JO: ${runJo.job_order_no || '-'} | Flight: ${runJo.flight_no || '-'}` : 'Mesin kosong';

        return `
          <button type="button" class="pp-mtile ${mState === 'berhenti' ? 'stopped' : ''}"
                  title="${PP.safeEsc(runTitle)}"
                  data-pp-open-area="${PP.safeEsc(area.id)}" data-pp-open-machine="${PP.safeEsc(m)}">
            <div class="pp-mrow">
              <span class="pp-mname pp-trunc">${PP.safeEsc(m)}</span>
              <span class="pp-dot pp-dot-${mState}"></span>
            </div>
            <div class="pp-mrow pp-mjo">
              <span class="pp-trunc pp-tnum" style="color:${mState==='berhenti'?'var(--pp-err-tx)':mState==='kosong'?'var(--pp-muted)':'var(--pp-ink)'}">
                ${PP.safeEsc(runLabel)}
              </span>
              ${runJo ? `<span class="pp-p pp-${runP}">${runP}</span>` : ''}
            </div>
            <div class="pp-bar"><div class="pp-bar-fill" style="width:${pct}%;background:${barCol}"></div></div>
            <div class="pp-mfoot pp-tnum">${PP.fmtJam(d.totalJam)} / ${kap} jam · ${d.queue.length} antre</div>
          </button>`;
      }).join('');

      const toggleMesinBtn = hasOverflowM ? `
        <button type="button" class="pp-more-btn" data-pp-expand="${PP.safeEsc(mKey)}" style="margin-top:8px">
          ${isExpandedM ? 'Tampilkan lebih sedikit ▴' : `Lihat ${hiddenMachines} mesin lainnya ▾`}
        </button>` : '';

      const sub = `${area.machines.length} mesin · ${jalan} jalan${berhenti ? ` · ${berhenti} berhenti` : ''}`;
      return `
        <div class="pp-col-mesin w${area.cols}">
          <div class="pp-col-head">
            <span class="pp-col-title">${area.no}. ${area.id}</span>
            <span class="pp-col-cnt pp-tnum">${totalJo} JO</span>
          </div>
          <div class="pp-col-sub">${sub}</div>
          <div class="pp-mgrid c${area.cols}">${tiles}</div>
          ${toggleMesinBtn}
        </div>`;
    };

    el.innerHTML = `
      <div class="pp-wrap">
        <div class="pp-head">
          <div>
            <div class="pp-subline">${shiftInfo.label} (${shiftInfo.rentang}) · Screen Jalur = ${screenJalur} · Konfirmasi Laptop Aktif</div>
            <h2 class="pp-title">Papan Produksi</h2>
          </div>
          <div class="pp-kpis">
            <button type="button" class="pp-kpi ${state.ppFilter==='ALL'?'active':''}" data-pp-filter="ALL">
              <div class="pp-kpi-lbl">JO di Papan</div>
              <div class="pp-kpi-val pp-tnum">${readyJos.length}</div>
            </button>
            <button type="button" class="pp-kpi ${state.ppFilter==='P1'?'active':''}" data-pp-filter="P1">
              <div class="pp-kpi-lbl">P1 Kritis</div>
              <div class="pp-kpi-val pp-tnum" style="color:var(--pp-err-tx)">${p1Count}</div>
            </button>
            <button type="button" class="pp-kpi ${state.ppFilter==='TELAT'?'active':''}" data-pp-filter="TELAT">
              <div class="pp-kpi-lbl">Telat</div>
              <div class="pp-kpi-val pp-tnum" style="color:var(--pp-err-tx)">${lateCount}</div>
            </button>
            <button type="button" class="pp-kpi ${state.ppFilter==='BERHENTI'?'active':''}" data-pp-filter="BERHENTI">
              <div class="pp-kpi-lbl">Mesin Berhenti</div>
              <div class="pp-kpi-val pp-tnum" style="color:var(--pp-warn-tx)">${stoppedM}</div>
            </button>
            <button type="button" class="pp-kpi" id="ppBtnRumusKpi">
              <div class="pp-kpi-lbl">Kapasitas Shift</div>
              <div class="pp-kpi-val pp-tnum" style="color:var(--pp-ok-tx)">${utilPct}%</div>
            </button>
          </div>
        </div>

        <div class="pp-toolbar">
          <input type="search" id="ppSearch" class="pp-input" placeholder="Cari Flight, No. JO, Customer, Spec..." value="${PP.safeEsc(state.ppQuery)}" style="min-width:220px">
          <div class="pp-chips">
            ${['ALL','P1','P2','P3','P4'].map(p => `
              <button type="button" class="pp-chip ${state.ppFilter===p?'active':''}" data-pp-filter="${p}">${p==='ALL'?'Semua':p}</button>
            `).join('')}
          </div>
          <div class="pp-spacer"></div>
          ${belumSiapCount > 0 ? `<button type="button" class="btn btn-sm" id="ppGoKelengkapan" title="JO yang belum dicek kelengkapan">Kelengkapan (${belumSiapCount})</button>` : ''}
          <select id="ppShiftSel" class="pp-select">
            <option value="1" ${PP.config.shiftAktif===1?'selected':''}>Shift 1 (07.00)</option>
            <option value="2" ${PP.config.shiftAktif===2?'selected':''}>Shift 2 (13.00)</option>
            <option value="3" ${PP.config.shiftAktif===3?'selected':''}>Shift 3 (19.00)</option>
          </select>
          <button type="button" class="btn btn-sm" id="ppBtnRumus">⚙ Ubah Rumus</button>
        </div>

        <div class="pp-legend">
          <strong>Prioritas:</strong>
          <span><span class="pp-p pp-P1">P1</span> Penting+Dekat</span>
          <span><span class="pp-p pp-P2">P2</span> Dekat</span>
          <span><span class="pp-p pp-P3">P3</span> Penting</span>
          <span><span class="pp-p pp-P4">P4</span> Biasa</span>
          <strong style="margin-left:8px">Mesin:</strong>
          <span><span class="pp-dot pp-dot-jalan"></span> Jalan</span>
          <span><span class="pp-dot pp-dot-berhenti"></span> Berhenti</span>
          <span><span class="pp-dot pp-dot-kosong"></span> Kosong</span>
          <span style="margin-left:auto">Klik kotak mesin untuk antrean · Klik kartu JO untuk detail &amp; konfirmasi</span>
        </div>

        <div class="pp-board">
          ${renderJoCol(1, 'Antre', 'Siap, menunggu masuk mesin', 'ANTRE')}
          ${PP.AREAS.map(renderAreaCol).join('')}
          ${renderJoCol(6, 'Quality Control', 'Dicek sebelum packing', 'QC')}
          ${renderJoCol(7, 'Logistik / Packing', 'Packing dan siap kirim', 'LOGISTIK')}
        </div>
      </div>
    `;

    el.querySelectorAll('[data-pp-filter]').forEach(btn => {
      btn.onclick = () => {
        const val = btn.dataset.ppFilter;
        state.ppFilter = (state.ppFilter === val && val !== 'ALL') ? 'ALL' : val;
        renderPapan(el);
      };
    });

    el.querySelectorAll('[data-pp-expand]').forEach(btn => {
      btn.onclick = () => {
        const key = btn.dataset.ppExpand;
        state.ppExpandedCols[key] = !state.ppExpandedCols[key];
        renderPapan(el);
      };
    });

    const inp = document.getElementById('ppSearch');
    if (inp) {
      inp.oninput = () => {
        const pos = inp.selectionStart;
        state.ppQuery = inp.value;
        renderPapan(el);
        const nxt = document.getElementById('ppSearch');
        if (nxt) { nxt.focus(); nxt.setSelectionRange(pos, pos); }
      };
    }

    const selShift = document.getElementById('ppShiftSel');
    if (selShift) {
      selShift.onchange = () => {
        PP.config.shiftAktif = Number(selShift.value) || 1;
        PP.saveConfig(PP.config);
        renderPapan(el);
      };
    }

    const btnKel = document.getElementById('ppGoKelengkapan');
    if (btnKel && typeof setPage === 'function') btnKel.onclick = () => setPage('siap');

    const openRumus = () => PP.openFormulaSettingsModal(() => renderPapan(el));
    document.getElementById('ppBtnRumus').onclick = openRumus;
    document.getElementById('ppBtnRumusKpi').onclick = openRumus;

    el.querySelectorAll('[data-pp-open-area]').forEach(btn => {
      btn.onclick = () => {
        state.ppView = 'DETAIL';
        state.ppArea = btn.dataset.ppOpenArea;
        state.ppMachine = btn.dataset.ppOpenMachine;
        renderPapan(el);
      };
    });

    el.querySelectorAll('[data-pp-jo]').forEach(card => {
      card.onclick = () => PP.openJoDetailModal(card.dataset.ppJo, el);
    });
  }
})();