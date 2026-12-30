'use strict';

// ============================================================
// 19B. TAB ARSIP TERKIRIM (CLOUD) — BERHALAMAN & PENCARIAN
//      - Menampilkan JO yang sudah terkirim per halaman (25 baris)
//      - Aman jika fungsi cloud fetchArchivePage belum aktif
// ============================================================

(function initArsipBerhalaman() {
  // Parameter yang mudah disesuaikan
  const PAGE_SIZE = 25; // jumlah baris per halaman

  // State internal khusus tab Arsip
  const arsipState = {
    page: 1,
    query: '',
    loading: false,
    error: '',
    rows: [],
    total: 0
  };

  function safeEsc(val) {
    return typeof esc === 'function' ? esc(val) : String(val ?? '');
  }

  function safeNum(val) {
    return typeof fmtNum === 'function' ? fmtNum(val) : String(val ?? 0);
  }

  function safeDate(val) {
    return typeof fmtDate === 'function' ? fmtDate(val) : String(val ?? '-');
  }

  // Ambil 1 halaman data arsip dari Cloud (Supabase)
  async function loadArsipPage(bodyEl) {
    if (!window.PTBAL_CLOUD || typeof window.PTBAL_CLOUD.fetchArchivePage !== 'function') {
      arsipState.loading = false;
      arsipState.error = 'Fungsi arsip Cloud (fetchArchivePage) belum tersedia. Pastikan js/cloud/03-ambil-data.js dan 07-aksi-keluar.js sudah diperbarui.';
      renderArsipBody(bodyEl);
      return;
    }

    arsipState.loading = true;
    arsipState.error = '';
    renderArsipBody(bodyEl);

    try {
      const res = await window.PTBAL_CLOUD.fetchArchivePage({
        page: arsipState.page,
        pageSize: PAGE_SIZE,
        query: arsipState.query.trim()
      });
      // Mendukung format { rows, total } maupun array langsung
      if (Array.isArray(res)) {
        arsipState.rows = res;
        arsipState.total = res.length;
      } else {
        arsipState.rows = Array.isArray(res && res.rows) ? res.rows : [];
        arsipState.total = Number(res && res.total) || arsipState.rows.length;
      }
    } catch (err) {
      arsipState.rows = [];
      arsipState.total = 0;
      arsipState.error = (err && err.message) ? err.message : 'Gagal mengambil data arsip dari Cloud.';
    } finally {
      arsipState.loading = false;
      renderArsipBody(bodyEl);
    }
  }

  // Gambar isi tab Arsip ke dalam #historiBody
  function renderArsipBody(bodyEl) {
    if (!bodyEl) return;
    const totalPages = Math.max(1, Math.ceil(arsipState.total / PAGE_SIZE));
    const recentDays = (window.PTBAL_CLOUD && typeof window.PTBAL_CLOUD.getArchiveRecentDays === 'function')
      ? window.PTBAL_CLOUD.getArchiveRecentDays()
      : 14;

    let contentHtml = '';
    if (arsipState.loading) {
      contentHtml = `<div class="empty-box">Memuat data arsip dari Cloud...</div>`;
    } else if (arsipState.error) {
      contentHtml = `<div class="empty-box" style="color:var(--err-text)">${safeEsc(arsipState.error)}</div>`;
    } else if (arsipState.rows.length === 0) {
      contentHtml = `<div class="empty-box">Tidak ada JO terkirim yang cocok dengan pencarian.</div>`;
    } else {
      contentHtml = `
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>No. JO</th>
                <th>Flight</th>
                <th>Customer</th>
                <th>Item</th>
                <th>Qty / Baik</th>
                <th>Mesin</th>
                <th>Tgl Kirim</th>
              </tr>
            </thead>
            <tbody>
              ${arsipState.rows.map((r, idx) => `
                <tr data-arsip-idx="${idx}" style="cursor:pointer">
                  <td class="tnum"><strong>${safeEsc(r.job_order_no || '-')}</strong></td>
                  <td class="tnum">${safeEsc(r.flight_no || '-')}</td>
                  <td>${safeEsc(r.customer_name || '-')}</td>
                  <td>${safeEsc(r.item_name || '-')}</td>
                  <td class="tnum">${safeNum(r.qty_produksi || 0)} / ${safeNum(r.qty_baik_akhir || 0)}</td>
                  <td>${safeEsc(r.mesin || '-')}</td>
                  <td class="tnum">${safeDate(r.delivery_date)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
        <div class="arsip-pager" style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:12px;flex-wrap:wrap">
          <span class="jo-meta">Halaman <strong class="tnum">${arsipState.page}</strong> dari <strong class="tnum">${totalPages}</strong> · Total <strong class="tnum">${safeNum(arsipState.total)}</strong> JO terkirim</span>
          <div style="display:flex;gap:8px">
            <button type="button" class="btn btn-sm" id="arsipPrev" ${arsipState.page <= 1 ? 'disabled' : ''}>← Sebelumnya</button>
            <button type="button" class="btn btn-sm" id="arsipNext" ${arsipState.page >= totalPages ? 'disabled' : ''}>Berikutnya →</button>
          </div>
        </div>
      `;
    }

    bodyEl.innerHTML = `
      <div class="filter-bar">
        <input class="input" id="arsipSearch" value="${safeEsc(arsipState.query)}" placeholder="Cari No. JO, Flight, PO, atau Customer..." style="max-width:340px">
        <button type="button" class="btn btn-sm btn-primary" id="arsipBtnCari">Cari</button>
        <button type="button" class="btn btn-sm" id="arsipBtnReset">Reset</button>
        <span class="jo-meta" style="margin-left:auto">Data ${safeEsc(recentDays)} hari terakhir juga ada di tab Lacak</span>
      </div>
      ${contentHtml}
    `;

    // Hubungkan tombol pencarian
    const inp = bodyEl.querySelector('#arsipSearch');
    const doSearch = () => {
      arsipState.query = inp ? inp.value : '';
      arsipState.page = 1;
      loadArsipPage(bodyEl);
    };

    const btnCari = bodyEl.querySelector('#arsipBtnCari');
    if (btnCari) btnCari.onclick = doSearch;
    if (inp) {
      inp.onkeydown = (e) => {
        if (e.key === 'Enter') doSearch();
      };
    }

    const btnReset = bodyEl.querySelector('#arsipBtnReset');
    if (btnReset) {
      btnReset.onclick = () => {
        arsipState.query = '';
        arsipState.page = 1;
        loadArsipPage(bodyEl);
      };
    }

    // Hubungkan tombol halaman Sebelumnya / Berikutnya
    const btnPrev = bodyEl.querySelector('#arsipPrev');
    if (btnPrev) {
      btnPrev.onclick = () => {
        if (arsipState.page > 1) {
          arsipState.page--;
          loadArsipPage(bodyEl);
        }
      };
    }

    const btnNext = bodyEl.querySelector('#arsipNext');
    if (btnNext) {
      btnNext.onclick = () => {
        if (arsipState.page < totalPages) {
          arsipState.page++;
          loadArsipPage(bodyEl);
        }
      };
    }

    // Klik baris arsip untuk membuka detail ringkas di panel samping (drawer)
    bodyEl.querySelectorAll('[data-arsip-idx]').forEach(tr => {
      tr.onclick = () => {
        const r = arsipState.rows[Number(tr.dataset.arsipIdx)];
        if (!r || typeof openModal !== 'function') return;
        openModal(`
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px">
            <h3 style="margin:0">Arsip JO · ${safeEsc(r.job_order_no || '-')}</h3>
            <button type="button" class="btn btn-sm" id="arsipCloseDet">Tutup</button>
          </div>
          <div class="table-wrap" style="box-shadow:none">
            <table>
              <tbody>
                <tr><th>Flight</th><td class="tnum">${safeEsc(r.flight_no || '-')}</td></tr>
                <tr><th>PO Customer</th><td class="tnum">${safeEsc(r.po_customer || '-')}</td></tr>
                <tr><th>Customer</th><td>${safeEsc(r.customer_name || '-')}</td></tr>
                <tr><th>Item</th><td>${safeEsc(r.item_name || '-')}</td></tr>
                <tr><th>Qty Produksi</th><td class="tnum">${safeNum(r.qty_produksi || 0)} pcs</td></tr>
                <tr><th>Qty Baik Akhir</th><td class="tnum">${safeNum(r.qty_baik_akhir || 0)} pcs</td></tr>
                <tr><th>Mesin</th><td>${safeEsc(r.mesin || '-')}</td></tr>
                <tr><th>Tanggal Kirim</th><td class="tnum">${safeDate(r.delivery_date)}</td></tr>
              </tbody>
            </table>
          </div>
        `, { drawer: true });
        const bClose = document.getElementById('arsipCloseDet');
        if (bClose) bClose.onclick = closeModal;
      };
    });
  }

  // Tempelkan tab baru ke halaman Histori tanpa merusak tab lama
  const origRenderHistoriHub = window.renderHistoriHub;
  if (typeof origRenderHistoriHub === 'function') {
    window.renderHistoriHub = function renderHistoriHubDenganArsip(el) {
      origRenderHistoriHub(el);
      if (!el) return;

      const tabs = el.querySelector('.tabs');
      if (tabs && !tabs.querySelector('[data-htab="arsip"]')) {
        const btn = document.createElement('button');
        btn.className = 'tab' + (state.historiTab === 'arsip' ? ' active' : '');
        btn.dataset.htab = 'arsip';
        btn.textContent = 'Arsip Terkirim (Cloud)';
        btn.onclick = () => {
          state.historiTab = 'arsip';
          render();
        };
        tabs.appendChild(btn);
      }

      if (state.historiTab === 'arsip') {
        const bodyEl = el.querySelector('#historiBody');
        loadArsipPage(bodyEl);
      }
    };
  }
})();