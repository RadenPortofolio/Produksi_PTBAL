'use strict';

// ============================================================
// 15B. HALAMAN KELENGKAPAN (KARTU BERSIH SERAGAM PAPAN PRODUKSI)
//      - Kartu luar bersih (Flight, No. JO, 2x2 Spec/Qty/Waktu/Tenggat, Rute)
//      - Pemisah seksi P1, P2, P3, P4 + batas kartu anti-scroll
//      - Klik kartu -> Modal Detail JO (bagian bawah diganti
//        KONFIRMASI KELENGKAPAN MATERIAL, bukan tahap produksi)
//      - Klik Konfirmasi -> peringatan yakin -> otomatis lengkap
//        & JO hilang dari Kelengkapan lalu pindah ke Antrean Produksi
// ============================================================

(function initKelengkapanKartu() {
  // ---- PARAMETER MUDAH DIUBAH ----
  const KEL_MAX_PER_SECTION = 6;   // Maks kartu per seksi P1-P4 saat filter "Semua"
  const KEL_MAX_SINGLE_PRIO = 10;  // Maks kartu saat memfilter 1 prioritas saja

  const PRIO_SECTIONS = [
    { id: 'P1', title: 'P1 — Kritis',  sub: 'Penting + Tenggat Dekat (prioritas utama)' },
    { id: 'P2', title: 'P2 — Dekat',   sub: 'Tenggat sudah mendekat' },
    { id: 'P3', title: 'P3 — Penting', sub: 'Customer / pesanan penting' },
    { id: 'P4', title: 'P4 — Biasa',   sub: 'Antrean reguler' }
  ];

  const kEsc = s => (typeof esc === 'function')
    ? esc(s)
    : String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));

  const kNum = n => (typeof fmtNum === 'function')
    ? fmtNum(n)
    : Number(n || 0).toLocaleString('id-ID');

  const kDate = iso => (typeof fmtDate === 'function') ? fmtDate(iso) : (iso || '-');
  const kPrio = jo => (typeof calcPriority === 'function') ? calcPriority(jo, state.priorityDays) : 'P4';
  const kLate = jo => (typeof isLate === 'function') ? isLate(jo) : false;

  // Ambil estimasi durasi dari modul 12a-rumus-durasi.js
  function getEstimasiWaktu(jo) {
    if (window.PP && typeof window.PP.hitungDurasiJo === 'function') {
      return window.PP.hitungDurasiJo(jo);
    }
    return { jam: 0, menit: 0, labelSingkat: '-', specTeks: jo.size_spec || '-' };
  }

  function fmtJamTotal(jam) {
    if (window.PP && typeof window.PP.fmtJam === 'function') return window.PP.fmtJam(jam);
    return Number(jam || 0).toFixed(1).replace('.', ',');
  }

  function getSyaratMaterial(jo) {
    if (typeof getDynamicRequirements === 'function') return getDynamicRequirements(jo);
    const a = String(jo.area || '').toLowerCase();
    if (a.includes('flexo') || a.includes('screen')) return ['Material', 'Plat/Film', 'Sampel'];
    if (a.includes('woven')) return ['Benang/Material', 'Program/Sampel'];
    return ['Bahan', 'Desain/Alat'];
  }

  function getRouteInfo(jo) {
    if (window.PP && typeof window.PP.getRouteLabel === 'function') return window.PP.getRouteLabel(jo);
    return jo.spec_route || jo.mesin || '-';
  }

  // Susun teks rumus waktu produksi agar selalu tampil rapi di dalam modal Detail JO
  function getRumusTeks(jo, dur) {
    if (dur && (dur.rumusTeks || dur.rumus || dur.formulaText || dur.penjelasan)) {
      return dur.rumusTeks || dur.rumus || dur.formulaText || dur.penjelasan;
    }
    const qty = Number(jo.qty_produksi || 0);
    const mSpec = String(jo.size_spec || dur?.specTeks || '').match(/(\d+(?:[.,]\d+)?)/);
    const mm = mSpec ? Number(mSpec[1].replace(',', '.')) : Number(dur?.panjangMm || 45);
    const meter = ((qty * mm) / 1000).toFixed(1).replace('.', ',');
    const areaKey = (window.PP && window.PP.config && window.PP.config.areas)
      ? Object.keys(window.PP.config.areas).find(k => k.toLowerCase().includes(String(jo.area || '').toLowerCase()))
      : '';
    const cfg = areaKey ? window.PP.config.areas[areaKey] : null;
    const speed = cfg ? cfg.speedMPerMenit : (dur?.speed || 5);
    const jalur = cfg ? cfg.jalur : (dur?.jalur || 1);
    return `(${kNum(qty)} pcs × ${mm} mm) ÷ 1.000 = ${meter} meter ÷ (${speed} m/mnt × ${jalur} jalur) = ${dur?.labelSingkat || '-'}`;
  }

  function syncKelState() {
    if (!state.kelTab || !['SEMUA', 'BELUM_DICEK', 'TAHAN'].includes(state.kelTab)) {
      state.kelTab = 'SEMUA';
    }
    if (!state.kelPrio || !['ALL', 'P1', 'P2', 'P3', 'P4'].includes(state.kelPrio)) {
      state.kelPrio = 'ALL';
    }
    if (typeof state.kelengkapanQuery === 'string' && state.kelengkapanQuery !== '' && !state.kelQuerySynced) {
      state.kelQuery = state.kelengkapanQuery;
      state.kelQuerySynced = true;
      state.kelTab = 'SEMUA';
      state.kelPrio = 'ALL';
    }
    if (typeof state.kelQuery !== 'string') state.kelQuery = state.siapQuery || '';
    if (!state.kelArea) state.kelArea = state.kelengkapanArea || state.siapArea || 'Semua';
    if (!state.kelExpandedPrio || typeof state.kelExpandedPrio !== 'object') state.kelExpandedPrio = {};
  }

  // Eksekusi saat user menekan "Ya, Yakin" -> semua material lengkap & JO pindah ke Antrean Produksi
  function eksekusiSiapDanPindah(jo, tutupFn) {
    if (typeof captureUndo === 'function') captureUndo();

    const reqs = getSyaratMaterial(jo);
    jo.material_checks = {};
    reqs.forEach(r => { jo.material_checks[r] = true; }); // Otomatis terceklis semua

    jo.readiness = 'SIAP';
    jo.hold_reason = '';
    jo.hold_note = '';

    if (typeof addLog === 'function') {
      addLog(
        'SIAP MATERIAL',
        jo.job_order_no,
        `Kelengkapan material (${reqs.join(', ')}) terkonfirmasi lengkap — pindah ke Antrean Papan Produksi (${jo.mesin || '-'}).`
      );
    }
    if (typeof saveState === 'function') saveState();
    if (typeof tutupFn === 'function') tutupFn();
    if (typeof render === 'function') render();
    if (typeof showToast === 'function') {
      showToast(`${jo.job_order_no} siap produksi — dipindahkan ke Antrean Papan Produksi.`, true);
    }
  }

  // Helper buka/tutup modal (memakai openModal bawaan agar seragam dengan Detail JO Papan Produksi)
  function tampilkanModal(html, onReady) {
    if (typeof openModal === 'function') {
      openModal(html);
      const closeFn = () => { if (typeof closeModal === 'function') closeModal(); };
      if (typeof onReady === 'function') onReady(closeFn);
      return;
    }

    // Fallback mandiri jika openModal tidak tersedia
    const old = document.getElementById('kelFallbackBackdrop');
    if (old) old.remove();
    const wrap = document.createElement('div');
    wrap.id = 'kelFallbackBackdrop';
    wrap.className = 'kel-modal-backdrop';
    wrap.innerHTML = `<div class="kel-modal-dialog">${html}</div>`;
    document.body.appendChild(wrap);
    const closeFn = () => wrap.remove();
    wrap.onclick = e => { if (e.target === wrap) closeFn(); };
    if (typeof onReady === 'function') onReady(closeFn);
  }

  // Aksi Tahan Material
  function bukaAksiTahan(joNo, tutupFn) {
    if (typeof tutupFn === 'function') tutupFn();
    if (typeof openHoldModal === 'function') {
      openHoldModal(joNo);
      return;
    }
    const j = state.jos.find(x => x.job_order_no === joNo);
    if (!j) return;
    const alasan = prompt(`Alasan menahan material untuk ${joNo}:`, j.hold_reason || 'Material belum datang');
    if (!alasan) return;
    if (typeof captureUndo === 'function') captureUndo();
    j.readiness = 'TAHAN';
    j.hold_reason = alasan.trim();
    j.scheduled_today = false;
    if (typeof addLog === 'function') addLog('KENDALA MATERIAL', j.job_order_no, j.hold_reason);
    if (typeof saveState === 'function') saveState();
    if (typeof render === 'function') render();
    if (typeof showToast === 'function') showToast(`${joNo} ditahan (${j.hold_reason}).`, true);
  }

  // ============================================================
  // MODAL DETAIL JO KHUSUS KELENGKAPAN
  // Bagian atas: persis Detail JO Papan Produksi
  // Bagian bawah: KONFIRMASI KELENGKAPAN MATERIAL (bukan tahap produksi)
  // ============================================================
  function bukaModalDetailKelengkapan(joNo) {
    const j = (Array.isArray(state.jos) ? state.jos : []).find(x => x.job_order_no === joNo);
    if (!j) return;

    const p = kPrio(j);
    const dur = getEstimasiWaktu(j);
    const late = kLate(j);
    const widthSpec = j.size_spec || dur.specTeks || '-';
    const routeTxt = getRouteInfo(j);
    const rumusTxt = getRumusTeks(j, dur);
    const reqs = getSyaratMaterial(j);
    const areaLabel = j.area || 'Produksi';
    const areaMesin = [j.area, j.mesin].filter(Boolean).join(' · ') || '-';
    const canAct = ['master', 'ppic', 'produksi'].includes(state.role);

    const statusTag = j.readiness === 'TAHAN'
      ? `<span class="kel-st kel-st-tahan">! Ditahan</span>`
      : `<span class="kel-st kel-st-belum">Menunggu Cek Material</span>`;

    const modalHtml = `
      <div class="kel-det-modal">
        <div class="kel-det-top">
          <strong class="kel-det-modal-lbl">Detail JO</strong>
          <button type="button" class="kel-det-x" id="kelDetCloseX" aria-label="Tutup">✕</button>
        </div>

        <div class="kel-det-hero">
          <div class="kel-det-hero-row">
            <h2 class="kel-det-flight pp-tnum">${kEsc(j.flight_no || j.job_order_no)}</h2>
            <span class="pp-p pp-${p}" style="font-size:12px;padding:3px 9px">${p}</span>
          </div>
          <div class="kel-det-jo-sub pp-tnum">${kEsc(j.job_order_no)}</div>
        </div>

        <div class="kel-det-grid">
          <div class="kel-det-box">
            <span class="kel-det-k">Customer</span>
            <strong class="kel-det-v">${kEsc(j.customer_name || '-')}</strong>
          </div>
          <div class="kel-det-box">
            <span class="kel-det-k">Qty Produksi</span>
            <strong class="kel-det-v pp-tnum">${kNum(j.qty_produksi)} pcs</strong>
          </div>
          <div class="kel-det-box">
            <span class="kel-det-k">Tenggat Kirim</span>
            <strong class="kel-det-v pp-tnum ${late ? 'is-late' : ''}">${kDate(j.delivery_date)}${late ? ' (Telat)' : ''}</strong>
          </div>
          <div class="kel-det-box">
            <span class="kel-det-k">Width Spec</span>
            <strong class="kel-det-v pp-tnum">${kEsc(widthSpec)}</strong>
          </div>
          <div class="kel-det-box">
            <span class="kel-det-k">Area &amp; Mesin</span>
            <strong class="kel-det-v">${kEsc(areaMesin)}</strong>
          </div>
          <div class="kel-det-box">
            <span class="kel-det-k">Waktu Produksi</span>
            <strong class="kel-det-v is-dur pp-tnum">${kEsc(dur.labelSingkat)}</strong>
          </div>
        </div>

        <div class="kel-det-rumus">
          <div class="kel-det-rumus-t">Rumus Waktu Produksi (${kEsc(areaLabel)})</div>
          <div class="kel-det-rumus-v pp-tnum">${kEsc(rumusTxt)}</div>
        </div>

        <div class="kel-det-route-box">
          <div class="kel-det-k">Rute Proses</div>
          <div class="kel-det-route-v">${kEsc(routeTxt)}</div>
        </div>

        <!-- PENGGANTI KONFIRMASI TAHAP (LAPTOP) -> KONFIRMASI KELENGKAPAN MATERIAL -->
        <div class="kel-det-mat-sec">
          <div class="kel-det-mat-head">
            <span class="kel-det-sec-title">KONFIRMASI KELENGKAPAN MATERIAL</span>
            ${statusTag}
          </div>

          <div class="kel-det-mat-card">
            <div class="kel-det-mat-desc">
              Syarat material area <strong>${kEsc(areaLabel)}</strong> yang harus tersedia sebelum masuk tahap produksi:
            </div>
            <ul class="kel-det-mat-list">
              ${reqs.map(r => `<li><span class="kel-dot-bullet"></span><strong>${kEsc(r)}</strong></li>`).join('')}
            </ul>

            ${j.readiness === 'TAHAN' ? `
              <div class="kel-hold-note" style="margin-top:10px">
                <strong>Alasan Ditahan:</strong> ${kEsc(j.hold_reason || 'Kendala material')}${j.hold_note ? ` — ${kEsc(j.hold_note)}` : ''}
              </div>` : ''}

            ${canAct ? `
              <div class="kel-det-mat-btns" id="kelActionBtns">
                <button type="button" class="btn btn-ok" id="kelBtnAskReady">✓ Konfirmasi Material Siap</button>
                ${j.readiness !== 'TAHAN' ? `<button type="button" class="btn btn-warn" id="kelBtnHold">! Kendala Material</button>` : ''}
              </div>

              <!-- Kotak Peringatan Yakin (muncul setelah tekan Konfirmasi Material Siap) -->
              <div class="kel-confirm-box" id="kelWarnConfirmBox" hidden>
                <div class="kel-confirm-head">
                  <span class="kel-warn-ico" aria-hidden="true">⚠</span>
                  <div>
                    <strong>Apakah Anda sudah yakin kesiapan material di atas sudah lengkap?</strong>
                    <div class="kel-confirm-sub">
                      Jika yakin, semua syarat material (<strong>${kEsc(reqs.join(', '))}</strong>) akan otomatis ditandai lengkap dan <strong>JO ini langsung hilang dari halaman Kelengkapan</strong> lalu berpindah ke <strong>Antrean Papan Produksi</strong>.
                    </div>
                  </div>
                </div>
                <div class="kel-confirm-actions">
                  <button type="button" class="btn btn-sm" id="kelBtnCancelReady">Batal</button>
                  <button type="button" class="btn btn-sm btn-ok" id="kelBtnYesReady">✓ Ya, Yakin &amp; Kirim ke Antrean</button>
                </div>
              </div>
            ` : `
              <div style="font-size:12px;color:var(--pp-muted,#6E5D64);margin-top:8px">
                Mode baca-saja — hanya Tim Produksi, PPIC, atau Master yang dapat mengonfirmasi kelengkapan material.
              </div>
            `}
          </div>
        </div>

        <div class="kel-det-foot">
          <button type="button" class="btn" id="kelDetCloseBtn">Tutup</button>
        </div>
      </div>
    `;

    tampilkanModal(modalHtml, closeFn => {
      const btnX = document.getElementById('kelDetCloseX');
      const btnTutup = document.getElementById('kelDetCloseBtn');
      if (btnX) btnX.onclick = closeFn;
      if (btnTutup) btnTutup.onclick = closeFn;

      const btnAsk = document.getElementById('kelBtnAskReady');
      const btnHold = document.getElementById('kelBtnHold');
      const warnBox = document.getElementById('kelWarnConfirmBox');
      const actBtns = document.getElementById('kelActionBtns');
      const btnCancel = document.getElementById('kelBtnCancelReady');
      const btnYes = document.getElementById('kelBtnYesReady');

      if (btnAsk && warnBox) {
        btnAsk.onclick = () => {
          warnBox.hidden = false;
          if (actBtns) actBtns.style.display = 'none';
          warnBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        };
      }
      if (btnCancel && warnBox) {
        btnCancel.onclick = () => {
          warnBox.hidden = true;
          if (actBtns) actBtns.style.display = '';
        };
      }
      if (btnYes) {
        btnYes.onclick = () => eksekusiSiapDanPindah(j, closeFn);
      }
      if (btnHold) {
        btnHold.onclick = () => bukaAksiTahan(j.job_order_no, closeFn);
      }
    });
  }

  // Render 1 kartu di halaman Kelengkapan (BERSIH — sama persis dengan kartu Antre di Papan Produksi)
  function renderSatuKartu(item) {
    const j = item.jo;
    const dur = item.dur;
    const p = item.prio;
    const late = kLate(j);
    const widthSpec = j.size_spec || dur.specTeks || '-';
    const routeTxt = getRouteInfo(j);

    return `
      <article class="pp-card kel-card-clean bl-${p}" data-kel-open="${kEsc(j.job_order_no)}">
        <div class="pp-c-top">
          <span class="pp-c-flight pp-trunc pp-tnum" title="Flight: ${kEsc(j.flight_no || '-')}">${kEsc(j.flight_no || j.job_order_no || '-')}</span>
          <div style="display:flex;align-items:center;gap:4px;flex:none">
            ${j.readiness === 'TAHAN' ? `<span class="kel-st kel-st-tahan">Ditahan</span>` : ''}
            <span class="pp-p pp-${p}">${p}</span>
          </div>
        </div>

        <div class="pp-c-jo pp-trunc pp-tnum" title="No. JO: ${kEsc(j.job_order_no || '-')}">${kEsc(j.job_order_no || '-')}</div>
        <div class="pp-c-cu pp-trunc" title="${kEsc(j.customer_name || '-')}">${kEsc(j.customer_name || '-')}</div>

        <div class="pp-c-grid">
          <div class="pp-c-kv">
            <span class="pp-c-k">WIDTH SPEC</span>
            <span class="pp-c-v pp-trunc pp-tnum" title="${kEsc(widthSpec)}">${kEsc(widthSpec)}</span>
          </div>
          <div class="pp-c-kv">
            <span class="pp-c-k">QTY</span>
            <span class="pp-c-v pp-trunc pp-tnum">${kNum(j.qty_produksi)} pcs</span>
          </div>
          <div class="pp-c-kv">
            <span class="pp-c-k">WAKTU PROD.</span>
            <span class="pp-c-v dur pp-trunc pp-tnum" title="${kEsc(dur.labelSingkat)}">${kEsc(dur.labelSingkat)}</span>
          </div>
          <div class="pp-c-kv">
            <span class="pp-c-k">TENGGAT</span>
            <span class="pp-c-v ${late ? 'late' : ''} pp-trunc pp-tnum">${kDate(j.delivery_date)}</span>
          </div>
        </div>

        <div class="pp-c-route pp-clamp-2" title="${kEsc(routeTxt)}">${kEsc(routeTxt)}</div>
      </article>`;
  }

  // Render Utama Halaman Kelengkapan
  function renderKelengkapanSeragam(el) {
    syncKelState();

    // Hanya tampilkan JO aktif yang BELUM SIAP (yang sudah SIAP otomatis hilang & pindah ke Papan Produksi)
    const pendingAll = (Array.isArray(state.jos) ? state.jos : [])
      .filter(j => !j.terkirim && j.readiness !== 'SIAP');

    const cntBelum = pendingAll.filter(j => j.readiness !== 'TAHAN').length;
    const cntTahan = pendingAll.filter(j => j.readiness === 'TAHAN').length;

    let baseList = pendingAll.filter(j => {
      if (state.kelTab === 'BELUM_DICEK') return j.readiness !== 'TAHAN';
      if (state.kelTab === 'TAHAN') return j.readiness === 'TAHAN';
      return true;
    });

    if (state.kelArea !== 'Semua') {
      const targetArea = state.kelArea.toLowerCase();
      baseList = baseList.filter(j => String(j.area || j.mesin || '').toLowerCase().includes(targetArea));
    }

    const q = state.kelQuery.trim().toLowerCase();
    if (q) {
      baseList = baseList.filter(j =>
        `${j.job_order_no} ${j.flight_no} ${j.customer_name} ${j.item_name} ${j.mesin} ${j.size_spec || ''} ${j.po_customer || ''}`
          .toLowerCase()
          .includes(q)
      );
    }

    const enriched = baseList.map(j => ({
      jo: j,
      prio: kPrio(j),
      dur: getEstimasiWaktu(j)
    }));

    const prioCounts = { P1: 0, P2: 0, P3: 0, P4: 0 };
    enriched.forEach(x => { if (prioCounts[x.prio] !== undefined) prioCounts[x.prio]++; });

    const filtered = state.kelPrio === 'ALL'
      ? enriched
      : enriched.filter(x => x.prio === state.kelPrio);

    filtered.sort((a, b) => {
      const la = kLate(a.jo) ? 0 : 1, lb = kLate(b.jo) ? 0 : 1;
      if (la !== lb) return la - lb;
      if (a.prio !== b.prio) return a.prio.localeCompare(b.prio);
      return String(a.jo.delivery_date || '').localeCompare(String(b.jo.delivery_date || ''));
    });

    const totalJamTampil = filtered.reduce((acc, x) => acc + Number(x.dur.jam || 0), 0);
    const limitPerSec = state.kelPrio === 'ALL' ? KEL_MAX_PER_SECTION : KEL_MAX_SINGLE_PRIO;

    const sectionsHtml = PRIO_SECTIONS.map(sec => {
      if (state.kelPrio !== 'ALL' && state.kelPrio !== sec.id) return '';
      const items = filtered.filter(x => x.prio === sec.id);
      if (items.length === 0) return '';

      const secJam = items.reduce((acc, x) => acc + Number(x.dur.jam || 0), 0);
      const isExpanded = !!state.kelExpandedPrio[sec.id];
      const hasMore = items.length > limitPerSec;
      const shown = (hasMore && !isExpanded) ? items.slice(0, limitPerSec) : items;
      const hidden = items.length - shown.length;

      return `
        <section class="kel-prio-sec sec-${sec.id}">
          <div class="kel-prio-head">
            <div class="kel-prio-title-wrap">
              <span class="pp-p pp-${sec.id}" style="font-size:12px;padding:3px 9px">${sec.id}</span>
              <div>
                <strong class="kel-prio-title">${sec.title}</strong>
                <span class="kel-prio-sub">${sec.sub}</span>
              </div>
            </div>
            <div class="kel-prio-meta pp-tnum">
              <span><strong>${items.length}</strong> JO</span>
              <span>·</span>
              <span>Est. <strong>${fmtJamTotal(secJam)} jam</strong></span>
            </div>
          </div>

          <div class="kel-grid" data-no-limit="true">
            ${shown.map(renderSatuKartu).join('')}
          </div>

          ${hasMore ? `
            <button type="button" class="pp-list-more-btn" data-kel-expand="${sec.id}">
              ${isExpanded
                ? `<span>Tampilkan lebih sedikit ${sec.id} (${limitPerSec} kartu)</span> <span>▴</span>`
                : `<span>Lihat ${hidden} JO ${sec.id} lainnya (tampil ${limitPerSec} dari ${items.length})</span> <span>▾</span>`}
            </button>` : ''}
        </section>`;
    }).join('');

    el.innerHTML = `
      <div class="pp-wrap kel-wrap">
        <div class="pp-head">
          <div>
            <div class="pp-subline">Klik kartu JO untuk melihat detail &amp; mengonfirmasi kelengkapan material sebelum masuk Antrean Produksi</div>
            <h2 class="pp-title">Cek Kelengkapan Material</h2>
          </div>

          <div class="pp-kpis">
            <button type="button" class="pp-kpi ${state.kelTab==='SEMUA'?'active':''}" data-kel-tab="SEMUA">
              <div class="pp-kpi-lbl">Menunggu Cek</div>
              <div class="pp-kpi-val pp-tnum" style="color:var(--pp-ink)">${pendingAll.length}</div>
            </button>
            <button type="button" class="pp-kpi ${state.kelTab==='BELUM_DICEK'?'active':''}" data-kel-tab="BELUM_DICEK">
              <div class="pp-kpi-lbl">Belum Dicek</div>
              <div class="pp-kpi-val pp-tnum" style="color:var(--pp-accent)">${cntBelum}</div>
            </button>
            <button type="button" class="pp-kpi ${state.kelTab==='TAHAN'?'active':''}" data-kel-tab="TAHAN">
              <div class="pp-kpi-lbl">Ditahan</div>
              <div class="pp-kpi-val pp-tnum" style="color:var(--pp-warn-tx)">${cntTahan}</div>
            </button>
            <div class="pp-kpi" style="cursor:default">
              <div class="pp-kpi-lbl">Est. Total Waktu</div>
              <div class="pp-kpi-val pp-tnum" style="color:var(--pp-info-tx)">${fmtJamTotal(totalJamTampil)} <span style="font-size:12px">jam</span></div>
            </div>
          </div>
        </div>

        <div class="pp-toolbar">
          <input type="search" id="kelSearchInp" class="pp-input" placeholder="Cari Flight, No. JO, Customer, Spec..." value="${kEsc(state.kelQuery)}" style="min-width:210px;flex:1">
          <div class="pp-chips" aria-label="Filter Prioritas">
            <button type="button" class="pp-chip ${state.kelPrio==='ALL'?'active':''}" data-kel-prio="ALL">Semua (${enriched.length})</button>
            ${['P1', 'P2', 'P3', 'P4'].map(p => `
              <button type="button" class="pp-chip ${state.kelPrio===p?'active':''}" data-kel-prio="${p}">${p} (${prioCounts[p]})</button>
            `).join('')}
          </div>
          <div class="pp-chips" aria-label="Filter Area">
            ${['Semua', 'Flexo', 'Woven', 'Screen', 'DTF'].map(a => `
              <button type="button" class="pp-chip ${state.kelArea===a?'active':''}" data-kel-area="${a}">${a}</button>
            `).join('')}
          </div>
          ${filtered.length && window.PTBAL_ACCESS && window.PTBAL_ACCESS.getAccess().canCheckMaterial ? `<button type="button" class="btn btn-sm btn-ok" id="kelSiapSemua">✓ Siapkan Semua JO, Kecuali...</button>` : ''}
        </div>

        ${filtered.length === 0 ? `
          <div class="empty-box" style="margin-top:12px">
            <strong>${pendingAll.length === 0 ? 'Semua JO sudah siap &amp; dipindahkan ke Antrean Produksi!' : 'Tidak ada JO yang cocok dengan filter ini.'}</strong>
            <div style="margin-top:6px;font-size:13px">
              ${pendingAll.length === 0 ? 'Silakan pantau pengerjaannya di halaman Papan Produksi.' : 'Coba ubah filter prioritas, area, atau kata pencarian.'}
            </div>
            ${typeof setPage === 'function' ? `<button type="button" class="btn btn-primary btn-sm" id="kelGoPapanBtn" style="margin-top:12px">Buka Papan Produksi →</button>` : ''}
          </div>
        ` : sectionsHtml}
      </div>
    `;

    // Event: Tab KPI
    el.querySelectorAll('[data-kel-tab]').forEach(b => {
      b.onclick = () => {
        state.kelTab = b.dataset.kelTab;
        state.kelExpandedPrio = {};
        renderKelengkapanSeragam(el);
      };
    });

    // Event: Filter Prioritas P1-P4
    el.querySelectorAll('[data-kel-prio]').forEach(b => {
      b.onclick = () => {
        state.kelPrio = b.dataset.kelPrio;
        state.kelExpandedPrio = {};
        renderKelengkapanSeragam(el);
      };
    });

    // Event: Filter Area
    el.querySelectorAll('[data-kel-area]').forEach(b => {
      b.onclick = () => {
        state.kelArea = b.dataset.kelArea;
        state.kelExpandedPrio = {};
        renderKelengkapanSeragam(el);
      };
    });

    // Event: Pencarian
    const inp = document.getElementById('kelSearchInp');
    if (inp) {
      inp.oninput = () => {
        const pos = inp.selectionStart;
        state.kelQuery = inp.value;
        state.kelengkapanQuery = inp.value;
        state.kelExpandedPrio = {};
        renderKelengkapanSeragam(el);
        const nxt = document.getElementById('kelSearchInp');
        if (nxt) { nxt.focus(); nxt.setSelectionRange(pos, pos); }
      };
    }

    // Event: Lihat lainnya per seksi prioritas
    el.querySelectorAll('[data-kel-expand]').forEach(b => {
      b.onclick = () => {
        const key = b.dataset.kelExpand;
        state.kelExpandedPrio[key] = !state.kelExpandedPrio[key];
        renderKelengkapanSeragam(el);
      };
    });

    const btnSemua = document.getElementById('kelSiapSemua');
    if (btnSemua) btnSemua.onclick = () => PP.bukaSiapSemua(filtered.map(x => x.jo.job_order_no));

    const btnGoPapan = document.getElementById('kelGoPapanBtn');
    if (btnGoPapan && typeof setPage === 'function') {
      btnGoPapan.onclick = () => setPage('papan');
    }

    // Event: Klik kartu -> buka Modal Detail JO khusus Kelengkapan Material
    el.querySelectorAll('[data-kel-open]').forEach(card => {
      card.onclick = () => bukaModalDetailKelengkapan(card.dataset.kelOpen);
    });
  }

  // Pengaman: jika modal Detail JO dipanggil dari tempat lain untuk JO yang belum SIAP,
  // otomatis arahkan ke modal Kelengkapan Material (bukan Konfirmasi Tahap Produksi)
  if (window.PP && typeof window.PP.openJoDetailModal === 'function') {
    const _origOpenJoModal = window.PP.openJoDetailModal;
    window.PP.openJoDetailModal = function (joNo, el) {
      const j = (Array.isArray(state.jos) ? state.jos : []).find(x => x.job_order_no === joNo);
      if (j && !j.terkirim && j.readiness !== 'SIAP') {
        bukaModalDetailKelengkapan(joNo);
        return;
      }
      return _origOpenJoModal(joNo, el);
    };
  }

  window.renderKesiapan = renderKelengkapanSeragam;
  window.renderKelengkapan = renderKelengkapanSeragam;
  window.bukaModalDetailKelengkapan = bukaModalDetailKelengkapan;
})();