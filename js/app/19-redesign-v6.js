'use strict';

// ============================================================
// 19. PAPAN PRODUKSI UTAMA V6 + FILTER BAGIAN (GELOMBANG 3)
//     (7 KOLOM + BANNER KELENGKAPAN + FILTER AREA + FILTER PRIORITAS)
// ============================================================

(function initPapanUtama() {
  const PP = (window.PP = window.PP || {});

  window.renderPapan = function renderPapan(el) {
    if (!state.ppView) state.ppView = 'BOARD';
    if (!state.ppFilter) state.ppFilter = 'ALL';
    if (!state.ppAreaFilter) state.ppAreaFilter = 'ALL';
    if (typeof state.ppQuery !== 'string') state.ppQuery = '';
    if (!state.ppArea) state.ppArea = 'Flexo';
    if (!state.ppMachine) state.ppMachine = 'Mesin 1';
    if (!state.ppExpandedCols || typeof state.ppExpandedCols !== 'object') state.ppExpandedCols = {};

    const allJos = Array.isArray(state.jos) ? state.jos : [];
    const activeJos = allJos.filter(j => !j.terkirim);
    const waitingReady = activeJos.filter(j => j.readiness !== 'SIAP');
    const readyJos = activeJos.filter(j => j.readiness === 'SIAP');

    if (state.ppView === 'DETAIL') {
      PP.renderDetailMesin(el, readyJos);
    } else {
      renderBoardUtama(el, readyJos, waitingReady);
    }
  };

  function renderBoardUtama(el, readyJos, waitingReady) {
    const kap = PP.config.kapasitasJam || 6;
    const shiftInfo = PP.SHIFTS[PP.config.shiftAktif || 1];
    const q = state.ppQuery.trim().toLowerCase();

    // Tampilkan bar filter area hanya jika akun bisa melihat lebih dari 1 area
    const availableAreas = Array.isArray(PP.AREAS) ? PP.AREAS : [];
    const showAreaBar = availableAreas.length > 1;
    const isValidArea = availableAreas.some(a => a.id === state.ppAreaFilter);
    const areaFilter = (showAreaBar && isValidArea) ? state.ppAreaFilter : 'ALL';

    const visibleAreas = areaFilter === 'ALL'
      ? availableAreas
      : availableAreas.filter(a => a.id === areaFilter);

    // Saring JO sesuai area yang dipilih (aman juga saat availableAreas kosong untuk QC/Logistik)
    const scopedReadyJos = (areaFilter === 'ALL' || visibleAreas.length === 0)
      ? readyJos
      : readyJos.filter(jo => PP.resolveAreaMachine(jo).area === areaFilter);

    const cocok = jo => {
      if (q) {
        const hay = `${jo.flight_no} ${jo.job_order_no} ${jo.customer_name} ${jo.item_name} ${jo.size_spec} ${jo.spec_route} ${jo.mesin} ${jo.po_customer || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (state.ppFilter === 'TELAT') return PP.safeLate(jo);
      if (state.ppFilter === 'BERHENTI') return PP.isStoppedJo(jo);
      if (['P1', 'P2', 'P3', 'P4'].includes(state.ppFilter)) return PP.safePrio(jo) === state.ppFilter;
      return true;
    };

    const filteredJos = scopedReadyJos.filter(cocok);
    const machineMap = PP.buildMachineData(readyJos);
    const pcsHot = PP.pcsHotCut(readyJos);

    // Data JO yang masih menunggu di halaman Kelengkapan
    const waitingHold = waitingReady.filter(j => j.readiness === 'TAHAN').length;
    const waitingMatched = q
      ? waitingReady.filter(j => `${j.job_order_no} ${j.flight_no} ${j.customer_name} ${j.item_name} ${j.mesin} ${j.po_customer || ''}`.toLowerCase().includes(q))
      : [];

    const okMenus = typeof getAllowedMenus === 'function' ? getAllowedMenus() : [];
    const targetKelPage = okMenus.includes('kelengkapan') ? 'kelengkapan' : (okMenus.includes('antrean') ? 'siap' : '');
    const canOpenKel = !!targetKelPage;

    const waitingBannerHtml = waitingReady.length > 0 ? `
      <div class="kel-papan-banner">
        <div>
          <strong>Menunggu Cek Kelengkapan: ${PP.safeNum(waitingReady.length)} JO</strong>
          <span>(${PP.safeNum(waitingReady.length - waitingHold)} belum dicek · ${PP.safeNum(waitingHold)} ditahan) — tidak ditampilkan di Papan Produksi sebelum dinyatakan SIAP.</span>
        </div>
        ${canOpenKel ? `<button type="button" class="btn btn-sm btn-primary" id="btnPapanGoKel">Buka Kelengkapan →</button>` : ''}
      </div>
    ` : '';

    const searchWaitHintHtml = waitingMatched.length > 0 ? `
      <div class="kel-hint">
        <span>Ditemukan <strong>${waitingMatched.length} JO</strong> cocok dengan "<strong>${PP.safeEsc(state.ppQuery.trim())}</strong>" yang masih menunggu di halaman <strong>Kelengkapan</strong> (${PP.safeEsc(waitingMatched.slice(0, 3).map(x => x.job_order_no).join(', '))}${waitingMatched.length > 3 ? ', ...' : ''}).</span>
        ${canOpenKel ? `<button type="button" class="btn btn-sm" id="btnPapanSearchKel">Cari di Kelengkapan →</button>` : ''}
      </div>
    ` : '';

    const p1Count = scopedReadyJos.filter(j => PP.safePrio(j) === 'P1').length;
    const lateCount = scopedReadyJos.filter(PP.safeLate).length;
    let stoppedM = 0, totalM = 0, usedHours = 0;
    visibleAreas.forEach(a => a.machines.forEach(m => {
      totalM++;
      const d = machineMap[`${a.id}::${m}`];
      if (!d) return;
      if (d.stopped) stoppedM++;
      usedHours += Math.min(d.totalJam, kap);
    }));
    const utilPct = totalM > 0 ? Math.round((usedHours / (totalM * kap)) * 100) : 0;
    const screenJalur = (PP.config.areas && PP.config.areas['Screen Print']) ? PP.config.areas['Screen Print'].jalur : 1;

    const areaCount = (id) => readyJos.filter(jo => PP.resolveAreaMachine(jo).area === id).length;

    const areaBarHtml = showAreaBar ? `
      <div class="pp-area-bar">
        <span class="pp-area-lbl">Filter Bagian:</span>
        <button type="button" class="pp-chip ${areaFilter === 'ALL' ? 'active' : ''}" data-pp-area-filter="ALL">Semua Area (${readyJos.length})</button>
        ${availableAreas.map(a => `
          <button type="button" class="pp-chip ${areaFilter === a.id ? 'active' : ''}" data-pp-area-filter="${PP.safeEsc(a.id)}">
            ${PP.safeEsc(a.id)} (${areaCount(a.id)})
          </button>
        `).join('')}
      </div>
    ` : '';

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
      const tiles = area.machines.map(m => {
        const d = machineMap[`${area.id}::${m}`] || { running: null, queue: [], stopped: false, totalJam: 0 };
        const mState = PP.statusTile(d);
        const info = d.info || PP.infoMesin(PP.mesinId(area.id, m));
        const pcs = area.id === 'Hot Cut & Fold' ? pcsHot[m] : null;
        const pakaiTinta = PP.TINTA_AREAS.includes(area.id);
        if (mState === 'jalan') jalan++;
        if (mState === 'berhenti') berhenti++;
        totalJo += (d.running ? 1 : 0) + d.queue.length;

        const over = d.totalJam > kap;
        const pct = Math.min(100, Math.round((d.totalJam / kap) * 100));
        const barCol = over ? '#D3111F' : (d.totalJam / kap > 0.85 ? '#EA580C' : '#B50E1B');
        const runJo = d.running ? d.running.jo : null;
        const runP = runJo ? PP.safePrio(runJo) : '';

        return `
          <button type="button" class="pp-mtile ${mState === 'berhenti' ? 'stopped' : ''}"
                  data-pp-open-area="${PP.safeEsc(area.id)}" data-pp-open-machine="${PP.safeEsc(m)}">
            <div class="pp-mrow">
              <span class="pp-mname pp-trunc">${PP.safeEsc(m)}</span>
              ${pcs ? `<span class="pp-mpcs pp-tnum" title="Qty SO yang sedang ada di tahap ini">${PP.safeNum(pcs.kini)} pcs</span>` : ''}
              ${pakaiTinta && info.tinta ? PP.tintaBadge(info.tinta) : ''}
              <span class="pp-dot pp-dot-${mState}"></span>
            </div>
            <div class="pp-mrow pp-mjo">
              <span class="pp-trunc" style="color:${mState === 'berhenti' ? 'var(--pp-err-tx)' : mState === 'jalan' ? 'var(--pp-ink)' : 'var(--pp-muted)'}">
                ${runJo ? PP.safeEsc(runJo.flight_no || runJo.job_order_no) : info.aktif ? (d.stopped ? 'JO berhenti' : 'Kosong') : PP.safeEsc(info.label)}
              </span>
              ${runJo ? `<span class="pp-p pp-${runP}">${runP}</span>` : ''}
            </div>
            <div class="pp-bar"><div class="pp-bar-fill" style="width:${pct}%;background:${barCol}"></div></div>
            <div class="pp-mfoot pp-tnum">${PP.fmtJam(d.totalJam)} / ${kap} jam · ${d.queue.length} antre</div>
            ${pcs && pcs.nanti ? `<div class="pp-mfoot pp-tnum">+${PP.safeNum(pcs.nanti)} pcs akan datang</div>` : ''}
          </button>`;
      }).join('');

      const sub = `${area.machines.length} mesin · ${jalan} jalan${berhenti ? ` · ${berhenti} berhenti` : ''}`;
      return `
        <div class="pp-col-mesin w${area.cols}">
          <div class="pp-col-head">
            <span class="pp-col-title">${area.no}. ${area.id}</span>
            <span class="pp-col-cnt pp-tnum">${totalJo} JO</span>
          </div>
          <div class="pp-col-sub">${sub}</div>
          <div class="pp-mgrid c${area.cols}">${tiles}</div>
        </div>`;
    };

    el.innerHTML = `
      <div class="pp-wrap">
        <div class="pp-head">
          <div>
            <div class="pp-subline">${shiftInfo.label} (${shiftInfo.rentang}) · Screen Jalur = ${screenJalur} · Fokus Area: <strong>${areaFilter === 'ALL' ? 'Semua Area' : PP.safeEsc(areaFilter)}</strong></div>
            <h2 class="pp-title">Papan Produksi</h2>
          </div>
          <div class="pp-kpis">
            <button type="button" class="pp-kpi ${state.ppFilter === 'ALL' ? 'active' : ''}" data-pp-filter="ALL">
              <div class="pp-kpi-lbl">JO di Papan</div>
              <div class="pp-kpi-val pp-tnum">${scopedReadyJos.length}</div>
            </button>
            <button type="button" class="pp-kpi ${state.ppFilter === 'P1' ? 'active' : ''}" data-pp-filter="P1">
              <div class="pp-kpi-lbl">P1 Kritis</div>
              <div class="pp-kpi-val pp-tnum" style="color:var(--pp-err-tx)">${p1Count}</div>
            </button>
            <button type="button" class="pp-kpi ${state.ppFilter === 'TELAT' ? 'active' : ''}" data-pp-filter="TELAT">
              <div class="pp-kpi-lbl">Telat</div>
              <div class="pp-kpi-val pp-tnum" style="color:var(--pp-err-tx)">${lateCount}</div>
            </button>
            <button type="button" class="pp-kpi ${state.ppFilter === 'BERHENTI' ? 'active' : ''}" data-pp-filter="BERHENTI">
              <div class="pp-kpi-lbl">Mesin Berhenti</div>
              <div class="pp-kpi-val pp-tnum" style="color:var(--pp-warn-tx)">${stoppedM}</div>
            </button>
            <button type="button" class="pp-kpi" id="ppBtnRumusKpi">
              <div class="pp-kpi-lbl">Kapasitas Shift</div>
              <div class="pp-kpi-val pp-tnum" style="color:var(--pp-ok-tx)">${utilPct}%</div>
            </button>
          </div>
        </div>

        ${waitingBannerHtml}

        <div class="pp-toolbar">
          <input type="search" id="ppSearch" class="pp-input" placeholder="Cari Flight, No. JO, Customer, Spec..." value="${PP.safeEsc(state.ppQuery)}" style="min-width:220px">
          <div class="pp-chips">
            ${['ALL', 'P1', 'P2', 'P3', 'P4'].map(p => `
              <button type="button" class="pp-chip ${state.ppFilter === p ? 'active' : ''}" data-pp-filter="${p}">${p === 'ALL' ? 'Semua' : p}</button>
            `).join('')}
          </div>
          <div class="pp-spacer"></div>
          <select id="ppShiftSel" class="pp-select">
            <option value="1" ${PP.config.shiftAktif === 1 ? 'selected' : ''}>Shift 1 (07.00)</option>
            <option value="2" ${PP.config.shiftAktif === 2 ? 'selected' : ''}>Shift 2 (13.00)</option>
            <option value="3" ${PP.config.shiftAktif === 3 ? 'selected' : ''}>Shift 3 (19.00)</option>
          </select>
          <button type="button" class="btn btn-sm" id="ppBtnRumus">⚙ Ubah Rumus</button>
        </div>

        ${areaBarHtml}
        ${searchWaitHintHtml}

        <div class="pp-legend">
          <strong>Prioritas:</strong>
          <span><span class="pp-p pp-P1">P1</span> Penting+Dekat</span>
          <span><span class="pp-p pp-P2">P2</span> Dekat</span>
          <span><span class="pp-p pp-P3">P3</span> Penting</span>
          <span><span class="pp-p pp-P4">P4</span> Biasa</span>
          <strong style="margin-left:8px">Mesin:</strong>
          <span><span class="pp-dot pp-dot-jalan"></span> Jalan</span>
          <span><span class="pp-dot pp-dot-berhenti"></span> Berhenti</span>
          <span><span class="pp-dot pp-dot-standby"></span> Standby</span>
          <span><span class="pp-dot pp-dot-kosong"></span> Kosong</span>
          <span style="margin-left:auto">Klik kotak mesin untuk antrean · Klik kartu JO untuk detail di panel kanan</span>
        </div>

        <div class="pp-board">
          ${renderJoCol(1, 'Antre', 'Siap, menunggu masuk mesin', 'ANTRE')}
          ${visibleAreas.map(renderAreaCol).join('')}
          ${renderJoCol(6, 'Quality Control', 'Dicek sebelum packing', 'QC')}
          ${renderJoCol(7, 'Logistik / Packing', 'Packing dan siap kirim', 'LOGISTIK')}
        </div>
      </div>
    `;

    const btnGoKel = document.getElementById('btnPapanGoKel');
    if (btnGoKel && typeof setPage === 'function') {
      btnGoKel.onclick = () => setPage(targetKelPage);
    }

    const btnSearchKel = document.getElementById('btnPapanSearchKel');
    if (btnSearchKel && typeof setPage === 'function') {
      btnSearchKel.onclick = () => {
        state.kelengkapanQuery = state.ppQuery;
        state.kelengkapanArea = 'Semua';
        state.kelengkapanStatus = 'semua';
        setPage(targetKelPage);
      };
    }

    el.querySelectorAll('[data-pp-filter]').forEach(btn => {
      btn.onclick = () => {
        const val = btn.dataset.ppFilter;
        state.ppFilter = (state.ppFilter === val && val !== 'ALL') ? 'ALL' : val;
        renderPapan(el);
      };
    });

    el.querySelectorAll('[data-pp-area-filter]').forEach(btn => {
      btn.onclick = () => {
        state.ppAreaFilter = btn.dataset.ppAreaFilter;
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

    const openRumus = () => PP.openFormulaSettingsModal(() => renderPapan(el));
    const btnRumus = document.getElementById('ppBtnRumus');
    const btnRumusKpi = document.getElementById('ppBtnRumusKpi');
    if (btnRumus) btnRumus.onclick = openRumus;
    if (btnRumusKpi) btnRumusKpi.onclick = openRumus;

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

// ============================================================
// DRAG-TO-SCROLL PAPAN PRODUKSI (GESER KANAN-KIRI DENGAN MOUSE)
// ============================================================
(function initPpBoardDragScroll() {
  // Cegah listener terpasang ganda
  if (window.__ppBoardDragReady) return;
  window.__ppBoardDragReady = true;

  // --- Pengaturan yang mudah diubah ---
  const DRAG_THRESHOLD = 6; // Jarak minimal (px) agar dianggap menggeser, bukan klik kartu
  const DRAG_SPEED = 1;     // Kecepatan geser (1 = pas mengikuti mouse, 1.3 = lebih cepat)

  const drag = {
    active: false,
    isDragging: false,
    board: null,
    startX: 0,
    startScrollLeft: 0
  };
  let suppressClick = false;
  let suppressTimer = null;

  function endDrag() {
    if (!drag.active) return;

    if (drag.isDragging) {
      suppressClick = true;
      clearTimeout(suppressTimer);
      // Batalkan flag setelah event click pada giliran yang sama selesai
      suppressTimer = setTimeout(() => { suppressClick = false; }, 60);
    }

    if (drag.board) drag.board.classList.remove('is-dragging');
    drag.active = false;
    drag.isDragging = false;
    drag.board = null;
  }

  document.addEventListener('pointerdown', (e) => {
    // Hanya aktif untuk klik kiri mouse; layar sentuh tetap pakai swipe bawaan
    if (e.button !== 0) return;
    if (e.pointerType && e.pointerType !== 'mouse') return;

    const target = e.target instanceof Element ? e.target : null;
    if (!target) return;

    const board = target.closest('.pp-board');
    if (!board) return;

    // Jangan ganggu kalau pengguna menekan kolom input/dropdown
    if (target.closest('input, select, textarea, option')) return;

    // Hanya aktif bila papan memang lebih lebar dari layar
    if (board.scrollWidth <= board.clientWidth) return;

    drag.active = true;
    drag.isDragging = false;
    drag.board = board;
    drag.startX = e.clientX;
    drag.startScrollLeft = board.scrollLeft;
  });

  document.addEventListener('pointermove', (e) => {
    if (!drag.active || !drag.board) return;

    // Jika data realtime merender ulang papan saat menahan mouse, hentikan aman
    if (!document.body.contains(drag.board)) {
      endDrag();
      return;
    }

    const dx = e.clientX - drag.startX;

    if (!drag.isDragging) {
      if (Math.abs(dx) < DRAG_THRESHOLD) return;
      drag.isDragging = true;
      drag.board.classList.add('is-dragging');

      // Hapus sorotan teks yang mungkin sempat muncul sebelum melewati threshold
      const sel = window.getSelection && window.getSelection();
      if (sel && sel.removeAllRanges) sel.removeAllRanges();
    }

    e.preventDefault();
    drag.board.scrollLeft = drag.startScrollLeft - (dx * DRAG_SPEED);
  });

  document.addEventListener('pointerup', endDrag);
  document.addEventListener('pointercancel', endDrag);
  window.addEventListener('blur', endDrag);

  // Cegah efek "menyeret bayangan" bawaan browser di atas papan
  document.addEventListener('dragstart', (e) => {
    const target = e.target instanceof Element ? e.target : null;
    if (target && target.closest('.pp-board')) e.preventDefault();
  });

  // Tangkap dan batalkan klik kartu yang tidak sengaja tepat setelah selesai menggeser
  document.addEventListener('click', (e) => {
    if (!suppressClick) return;
    const target = e.target instanceof Element ? e.target : null;
    if (!target || !target.closest('.pp-board')) return;

    e.preventDefault();
    e.stopPropagation();
    suppressClick = false;
    clearTimeout(suppressTimer);
  }, true);
})();