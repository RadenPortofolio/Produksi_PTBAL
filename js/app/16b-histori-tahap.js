'use strict';

// ============================================================
// 16B. HISTORI & LACAK PROGRES JO (LAPTOP)
//      - Dipisah 5 tahap: Material/Belum Siap -> Antrean ->
//        Sedang Produksi -> QC & Logistik -> Selesai/Terkirim
//      - Search cepat + batas kartu anti-scroll
//      - Tombol Scan Foto JO DIHAPUS dari Laptop (pindah ke HP)
// ============================================================

(function initHistoriBertahap() {
  // Parameter mudah diubah
  const MAX_PER_STAGE_ALL = 6;
  const MAX_PER_STAGE_ONE = 12;

  const STAGES = [
    { id: 'BELUM_SIAP',  label: '1. Material / Belum Siap', sub: 'Menunggu cek kelengkapan material atau ditahan', badge: 'hst-b-warn' },
    { id: 'ANTRE',       label: '2. Antrean Produksi',      sub: 'Material siap, menunggu giliran mesin',          badge: 'hst-b-neu'  },
    { id: 'PRODUKSI',    label: '3. Sedang Produksi',       sub: 'Sedang proses cetak / finishing di lantai',      badge: 'hst-b-info' },
    { id: 'QC_LOGISTIK', label: '4. QC & Logistik',         sub: 'Pengecekan QC dan packing siap kirim',           badge: 'hst-b-purp' },
    { id: 'SELESAI',     label: '5. Selesai / Terkirim',    sub: 'Selesai dikerjakan dan sudah dikirim',           badge: 'hst-b-ok'   }
  ];

  function classifyStage(jo) {
    if (jo.terkirim) return 'SELESAI';
    if (jo.readiness !== 'SIAP') return 'BELUM_SIAP';

    const steps = Array.isArray(jo.steps) ? jo.steps : [];
    const cur = steps.find(s => s.status !== 'SELESAI');
    if (!cur) return 'QC_LOGISTIK';

    const div = String(cur.divisi || '').toLowerCase();
    if (div.includes('qc') || div.includes('gudang') || div.includes('logistik')) return 'QC_LOGISTIK';
    if (cur.status === 'MENUNGGU' && div.includes('prod')) return 'ANTRE';
    return 'PRODUKSI';
  }

  function renderLacakBertahap(el) {
    if (!state.histStage) state.histStage = 'ALL';
    if (typeof state.lacakQuery !== 'string') state.lacakQuery = '';
    if (!state.histExpanded || typeof state.histExpanded !== 'object') state.histExpanded = {};

    const acc = window.PTBAL_ACCESS ? window.PTBAL_ACCESS.getAccess() : null;
    const allJos = (Array.isArray(state.jos) ? state.jos : []).filter(j => !acc || acc.joInMyScope(j));
    const q = state.lacakQuery.trim().toLowerCase();

    const matched = allJos.filter(j => {
      if (!q) return true;
      const hay = `${j.job_order_no} ${j.flight_no} ${j.customer_name} ${j.item_name} ${j.mesin} ${j.area} ${j.po_customer || ''}`.toLowerCase();
      return hay.includes(q);
    });

    const grouped = {};
    STAGES.forEach(s => { grouped[s.id] = []; });
    matched.forEach(j => { grouped[classifyStage(j)].push(j); });

    Object.keys(grouped).forEach(k => {
      grouped[k].sort((a, b) => {
        if (k === 'SELESAI') return String(b.delivery_date || '').localeCompare(String(a.delivery_date || ''));
        const pa = calcPriority(a, state.priorityDays);
        const pb = calcPriority(b, state.priorityDays);
        if (pa !== pb) return pa.localeCompare(pb);
        return String(a.delivery_date || '').localeCompare(String(b.delivery_date || ''));
      });
    });

    const maxCard = state.histStage === 'ALL' ? MAX_PER_STAGE_ALL : MAX_PER_STAGE_ONE;

    const renderCard = j => {
      const p = calcPriority(j, state.priorityDays);
      const late = !j.terkirim && isLate(j);
      const steps = Array.isArray(j.steps) ? j.steps : [];
      const done = j.terkirim ? steps.length : steps.filter(s => s.status === 'SELESAI').length;
      const total = steps.length || 1;
      const pct = Math.round((done / total) * 100);
      const dur = (window.PP && PP.hitungDurasiJo) ? PP.hitungDurasiJo(j) : { labelSingkat: '-', specTeks: '-' };

      const cur = steps.find(s => s.status !== 'SELESAI');
      const isStop = !j.terkirim && steps.some(s => s.status === 'BERHENTI');
      let stBadge = `<span class="hst-badge hst-b-neu">${esc(cur ? cur.divisi : 'Siap Kirim')}</span>`;
      if (j.terkirim) stBadge = `<span class="hst-badge hst-b-ok">Terkirim</span>`;
      else if (j.readiness === 'TAHAN') stBadge = `<span class="hst-badge hst-b-warn">Ditahan</span>`;
      else if (j.readiness !== 'SIAP') stBadge = `<span class="hst-badge hst-b-neu">Cek Material</span>`;
      else if (isStop) stBadge = `<span class="hst-badge hst-b-err">Berhenti</span>`;
      else if (cur && cur.status === 'DIKERJAKAN') stBadge = `<span class="hst-badge hst-b-info">Berjalan</span>`;

      return `
        <article class="pp-card kel-card-clean bl-${p} ${j.terkirim ? 'hst-done' : ''}" data-hst-jo="${esc(j.job_order_no)}">
          <div class="pp-c-top">
            <span class="pp-c-flight pp-trunc pp-tnum" title="Flight: ${esc(j.flight_no || '-')}">${esc(j.flight_no || '-')}</span>
            <div style="display:flex;align-items:center;gap:4px;flex:none">
              ${stBadge}
              <span class="pp-p pp-${p}">${p}</span>
            </div>
          </div>
          <div class="pp-c-jo pp-trunc pp-tnum">${esc(j.job_order_no)} · ${esc(j.mesin || j.area || '-')}</div>
          <div class="pp-c-cu pp-trunc">${esc(j.customer_name || '-')}</div>

          <div class="pp-c-grid">
            <div class="pp-c-kv">
              <span class="pp-c-k">ITEM</span>
              <span class="pp-c-v pp-trunc">${esc(j.item_name || '-')}</span>
            </div>
            <div class="pp-c-kv">
              <span class="pp-c-k">QTY</span>
              <span class="pp-c-v pp-tnum">${fmtNum(j.qty_produksi)} pcs</span>
            </div>
            <div class="pp-c-kv">
              <span class="pp-c-k">EST. WAKTU</span>
              <span class="pp-c-v dur pp-tnum">${esc(dur.labelSingkat)}</span>
            </div>
            <div class="pp-c-kv">
              <span class="pp-c-k">TENGGAT</span>
              <span class="pp-c-v ${late ? 'late' : ''} pp-tnum">${fmtDate(j.delivery_date)}</span>
            </div>
          </div>

          <div class="hst-prog-row">
            <div class="hst-prog-bar"><span style="width:${pct}%"></span></div>
            <span class="hst-prog-txt pp-tnum">${done}/${total} tahap</span>
          </div>
        </article>`;
    };

    const sectionsHtml = STAGES.map(sec => {
      if (state.histStage !== 'ALL' && state.histStage !== sec.id) return '';
      const list = grouped[sec.id];
      if (!list.length) return '';
      const isExp = !!state.histExpanded[sec.id];
      const hasMore = list.length > maxCard;
      const shown = (hasMore && !isExp) ? list.slice(0, maxCard) : list;
      const hidden = list.length - shown.length;

      return `
        <section class="kel-prio-sec hst-sec">
          <div class="kel-prio-head">
            <div class="kel-prio-title-wrap">
              <span class="hst-badge ${sec.badge}" style="font-size:12px;padding:4px 10px">${list.length} JO</span>
              <div>
                <strong class="kel-prio-title">${sec.label}</strong>
                <span class="kel-prio-sub">${sec.sub}</span>
              </div>
            </div>
          </div>
          <div class="kel-grid" data-no-limit="true">${shown.map(renderCard).join('')}</div>
          ${hasMore ? `
            <button type="button" class="pp-list-more-btn" data-hst-exp="${sec.id}">
              ${isExp
                ? `<span>Tampilkan lebih sedikit (${maxCard} kartu)</span> <span>▴</span>`
                : `<span>Lihat ${hidden} JO lainnya di ${sec.label}</span> <span>▾</span>`}
            </button>` : ''}
        </section>`;
    }).join('');

    const canExport = ['master', 'ppic'].includes(state.role);

    el.innerHTML = `
      <div class="pp-wrap hst-wrap">
        <div class="pp-kpis" style="margin-bottom:12px">
          ${STAGES.map(s => `
            <button type="button" class="pp-kpi ${state.histStage === s.id ? 'active' : ''}" data-hst-stage="${s.id}">
              <div class="pp-kpi-lbl">${s.label.replace(/^\d+\.\s*/, '')}</div>
              <div class="pp-kpi-val pp-tnum">${grouped[s.id].length}</div>
            </button>`).join('')}
        </div>

        <div class="pp-toolbar">
          <input type="search" id="hstSearchInp" class="pp-input"
                 placeholder="Cari Flight Number, No. JO, Customer, Item, Mesin..."
                 value="${esc(state.lacakQuery)}" style="min-width:240px;flex:1">
          <div class="pp-chips">
            <button type="button" class="pp-chip ${state.histStage === 'ALL' ? 'active' : ''}" data-hst-stage="ALL">Semua (${matched.length})</button>
            ${STAGES.map(s => `
              <button type="button" class="pp-chip ${state.histStage === s.id ? 'active' : ''}" data-hst-stage="${s.id}">
                ${s.label.replace(/^\d+\.\s*/, '')} (${grouped[s.id].length})
              </button>`).join('')}
          </div>
          ${canExport ? `<button type="button" class="btn btn-sm btn-primary" id="hstExportCsv">Unduh CSV GR2</button>` : ''}
        </div>

        ${!sectionsHtml ? `
          <div class="empty-box" style="margin-top:12px">
            <strong>Tidak ada JO pada filter ini.</strong>
            <div style="font-size:13px;margin-top:4px">Coba ubah kata pencarian atau pilih tombol "Semua".</div>
          </div>` : sectionsHtml}
      </div>
    `;

    const inp = document.getElementById('hstSearchInp');
    if (inp) {
      inp.oninput = () => {
        const pos = inp.selectionStart;
        state.lacakQuery = inp.value;
        state.histExpanded = {};
        renderLacakBertahap(el);
        const nxt = document.getElementById('hstSearchInp');
        if (nxt) { nxt.focus(); nxt.setSelectionRange(pos, pos); }
      };
    }

    el.querySelectorAll('[data-hst-stage]').forEach(b => {
      b.onclick = () => {
        const v = b.dataset.hstStage;
        state.histStage = (state.histStage === v && v !== 'ALL') ? 'ALL' : v;
        state.histExpanded = {};
        renderLacakBertahap(el);
      };
    });

    el.querySelectorAll('[data-hst-exp]').forEach(b => {
      b.onclick = () => {
        const id = b.dataset.hstExp;
        state.histExpanded[id] = !state.histExpanded[id];
        renderLacakBertahap(el);
      };
    });

    const bCsv = document.getElementById('hstExportCsv');
    if (bCsv && typeof exportGr2Csv === 'function') bCsv.onclick = exportGr2Csv;

    el.querySelectorAll('[data-hst-jo]').forEach(card => {
      card.onclick = () => {
        const joNo = card.dataset.hstJo;
        const j = (state.jos || []).find(x => x.job_order_no === joNo);
        if (!j) return;
        if (!j.terkirim && j.readiness !== 'SIAP' && typeof window.bukaModalDetailKelengkapan === 'function') {
          window.bukaModalDetailKelengkapan(joNo);
        } else if (window.PP && typeof PP.openJoDetailModal === 'function') {
          PP.openJoDetailModal(joNo, el);
        } else if (typeof showJoDetailModal === 'function') {
          showJoDetailModal(joNo);
        }
      };
    });
  }

  // Ganti renderLacak (dipakai oleh tab "Lacak Progres JO" di renderHistoriHub)
  // Defaultkan tab Histori langsung ke 'lacak' agar 5 tahap langsung terlihat
  const origHistoriHub = window.renderHistoriHub;
  window.renderLacak = renderLacakBertahap;
  window.renderHistoriHub = function renderHistoriHubV8(el) {
    if (!state.historiTab) state.historiTab = 'lacak';
    if (typeof origHistoriHub === 'function') origHistoriHub(el);
  };
})();