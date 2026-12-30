'use strict';

// ============================================================
// 12F. PEMBATAS OTOMATIS 10 BARIS + "LIHAT LEBIH BANYAK"
//      Berlaku untuk SEMUA halaman (Laporan, Antrean, Histori,
//      Kelengkapan, Akun, dll.) KECUALI halaman Input JO.
// ============================================================

(function initGlobalListLimiter() {
  const SKIP_PAGES = ['input', 'papan', 'jadwal', 'hp']; // Halaman yang tidak dibatasi otomatis
  const GROUP_SELECTORS = [
    '.flight-group',
    '.kel-card',
    '.hist-item',
    '.log-item'
  ];

  let isApplying = false;

  function getCurrentPage() {
    if (typeof state !== 'undefined' && state && state.page) return String(state.page);
    return document.body.dataset.page || '';
  }

  function getLimit() {
    return (window.PP && Number(window.PP.MAX_LIST_ROWS_GLOBAL)) || 10;
  }

  function createToggleBtn(totalCount, limit, labelSatuan, onToggle) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pp-list-more-btn';
    btn.dataset.ppLimitBtn = '1';

    let expanded = false;
    const hiddenCount = totalCount - limit;

    const syncLabel = () => {
      btn.innerHTML = expanded
        ? `<span>Tampilkan lebih sedikit (${limit} ${labelSatuan})</span> <span>▴</span>`
        : `<span>Lihat ${hiddenCount} ${labelSatuan} lainnya (tampil ${limit} dari ${totalCount})</span> <span>▾</span>`;
    };

    syncLabel();
    btn.onclick = () => {
      expanded = !expanded;
      onToggle(expanded);
      syncLabel();
    };
    return btn;
  }

  // 1. Batasi semua <table> di dalam #appMain
  function applyTableLimits(mainEl, limit) {
    const tables = mainEl.querySelectorAll('table:not([data-no-limit="true"])');
    tables.forEach(tbl => {
      if (tbl.dataset.ppLimited === '1') return;
      const tbody = tbl.tBodies && tbl.tBodies[0];
      if (!tbody) return;

      const rows = Array.from(tbody.rows);
      if (rows.length <= limit) return;

      tbl.dataset.ppLimited = '1';
      const setVisible = showAll => {
        rows.forEach((tr, idx) => {
          if (idx >= limit) tr.classList.toggle('pp-row-hidden', !showAll);
        });
      };

      setVisible(false);

      const btn = createToggleBtn(rows.length, limit, 'baris', showAll => {
        setVisible(showAll);
        if (!showAll) {
          const anchor = tbl.closest('.table-wrap, .bal-table-wrap, .pp-tbl-wrap') || tbl;
          anchor.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      });

      // Taruh tombol tepat di luar pembungkus scroll horizontal agar selalu rata & penuh
      const wrap = tbl.closest('.table-wrap, .bal-table-wrap, .pp-tbl-wrap');
      const targetAfter = (wrap && mainEl.contains(wrap)) ? wrap : tbl;
      if (targetAfter.parentNode) {
        targetAfter.parentNode.insertBefore(btn, targetAfter.nextSibling);
      }
    });
  }

  // 2. Batasi daftar kartu/grup berulang (misalnya grup Flight di Kelengkapan)
  function applyGroupLimits(mainEl, limit) {
    GROUP_SELECTORS.forEach(sel => {
      const items = Array.from(mainEl.querySelectorAll(`${sel}:not([data-no-limit="true"])`));
      if (items.length <= limit) return;

      // Kelompokkan berdasarkan parent yang sama
      const byParent = new Map();
      items.forEach(el => {
        const p = el.parentElement;
        if (!p || p.dataset.ppGroupLimited === sel) return;
        if (!byParent.has(p)) byParent.set(p, []);
        byParent.get(p).push(el);
      });

      byParent.forEach((list, parent) => {
        if (list.length <= limit) return;
        parent.dataset.ppGroupLimited = sel;

        const setVisible = showAll => {
          list.forEach((node, idx) => {
            if (idx >= limit) node.classList.toggle('pp-row-hidden', !showAll);
          });
        };

        setVisible(false);

        const btn = createToggleBtn(list.length, limit, 'item', showAll => {
          setVisible(showAll);
          if (!showAll) list[0].scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        });

        const lastNode = list[list.length - 1];
        if (lastNode && lastNode.parentNode) {
          lastNode.parentNode.insertBefore(btn, lastNode.nextSibling);
        }
      });
    });
  }

  function runLimiter() {
    if (isApplying) return;
    const page = getCurrentPage();
    if (SKIP_PAGES.includes(page)) return;

    const mainEl = document.getElementById('appMain');
    if (!mainEl) return;

    isApplying = true;
    try {
      const limit = getLimit();
      applyTableLimits(mainEl, limit);
      applyGroupLimits(mainEl, limit);
    } finally {
      isApplying = false;
    }
  }

  // Pantau perubahan isi #appMain secara otomatis (pindah menu, ganti tab, filter)
  function startObserver() {
    const mainEl = document.getElementById('appMain');
    if (!mainEl) return;

    const obs = new MutationObserver(() => {
      if (isApplying) return;
      requestAnimationFrame(runLimiter);
    });
    obs.observe(mainEl, { childList: true, subtree: true });
    runLimiter();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startObserver);
  } else {
    startObserver();
  }
})();