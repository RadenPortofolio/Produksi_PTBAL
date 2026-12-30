'use strict';

// ============================================================
// 19A. HAK AKSES PER DIVISI (PPIC ADMIN, PPIC MATERIAL, TL, MASTER)
//      + AREA WOVEN DI PAPAN PRODUKSI + FILTER KOLOM LAPTOP
// ============================================================

(function initHakAksesDivisi() {
  const PP = (window.PP = window.PP || {});

  // ------------------------------------------------------------
  // 1. TAMBAHKAN AREA WOVEN KE PAPAN PRODUKSI (JIKA BELUM ADA)
  // ------------------------------------------------------------
  if (Array.isArray(PP.AREAS) && !PP.AREAS.some(a => a.id === 'Woven')) {
    PP.AREAS.splice(1, 0, {
      no: 3,
      id: 'Woven',
      cols: 1,
      machines: ['MC.03 Woven', 'MC.10 Woven', 'MC.19 Woven']
    });
    // Rapikan nomor urut kolom area
    PP.AREAS.forEach((a, idx) => { a.no = idx + 2; });
  }
  if (PP.DEFAULT_CONFIG && PP.DEFAULT_CONFIG.areas && !PP.DEFAULT_CONFIG.areas['Woven']) {
    PP.DEFAULT_CONFIG.areas['Woven'] = {
      jalur: 1,
      speedMPerMenit: 10,
      settingPerJalurDetik: 180,
      gantiSizeDetik: 60,
      totalSizeDefault: 1,
      modeGantiSize: 'FLEXO'
    };
  }
  if (PP.config && PP.config.areas && !PP.config.areas['Woven']) {
    PP.config.areas['Woven'] = { ...PP.DEFAULT_CONFIG.areas['Woven'] };
  }

  // Perbaiki deteksi area agar Woven terdeteksi ke kolom Woven
  const origDetectArea = PP.detectArea;
  PP.detectArea = function detectAreaWithWoven(jo) {
    const dariTahap = PP.areaDariTahap ? PP.areaDariTahap(jo) : null;
    if (dariTahap) return dariTahap;
    const txt = `${jo.area || ''} ${jo.mesin || ''} ${jo.spec_route || ''} ${jo.item_name || ''}`.toLowerCase();
    if (txt.includes('woven') || /mc\.?\s*(03|10|19)/i.test(txt)) return 'Woven';
    if (typeof origDetectArea === 'function') return origDetectArea(jo);
    return 'Flexo';
  };

  // Pastikan mesin Woven baru dari Excel ikut muncul otomatis di kolom Woven
  function syncWovenMachinesFromState() {
    const wovenArea = (PP.AREAS || []).find(a => a.id === 'Woven');
    if (!wovenArea || !Array.isArray(state.machines)) return;
    state.machines.forEach(m => {
      const isWov = String(m.area || '').toLowerCase() === 'woven' || String(m.id || '').toLowerCase().includes('woven');
      if (isWov && m.id && !wovenArea.machines.includes(m.id)) {
        wovenArea.machines.push(m.id);
      }
    });
  }

  // ------------------------------------------------------------
  // 2. ANALISIS PERAN & BATASAN AKUN AKTIF
  // ------------------------------------------------------------
  function normalizeAreaName(raw) {
    const s = String(raw || '').toLowerCase();
    if (!s || s === 'semua' || s.includes('kantor') || s.includes('area produksi')) return 'ALL';
    if (s.includes('woven')) return 'Woven';
    if (s.includes('flexo')) return 'Flexo';
    if (s.includes('screen') || s.includes('sablon')) return 'Screen Print';
    if (s.includes('ultra') || s.includes('sonic')) return 'Ultra Sonic';
    if (s.includes('finish') || s.includes('hot cut') || s.includes('fold')) return 'Hot Cut & Fold';
    return 'ALL';
  }

  function getAccess() {
    const role = state.role || 'master';
    const prof = state.userProfile || {};
    const divTxt = String(prof.divisi || '').toLowerCase();
    const nameTxt = String(prof.full_name || '').toLowerCase();
    const mailTxt = String(prof.email || '').toLowerCase();
    const mesinTxt = String(prof.mesin || '').trim();

    const isMaster = role === 'master';
    const isPpic = role === 'ppic';

    // Bedakan PPIC Admin (Input JO) vs PPIC Material/Produksi (Cek Kesiapan Material)
    const isMaterialHint = (
      divTxt.includes('material') || divTxt.includes('kesiapan') || divTxt.includes('produksi') ||
      nameTxt.includes('material') || mailTxt.includes('material')
    );
    const isAdminHint = (
      divTxt.includes('admin') || divTxt.includes('input') ||
      nameTxt.includes('admin') || nameTxt.includes('input') ||
      mailTxt.includes('admin') || mailTxt.includes('input')
    );

    const isPpicAdmin = isPpic && isAdminHint && !isMaterialHint;
    const isPpicMaterial = isPpic && !isPpicAdmin;

    const isTlProd = role === 'produksi';
    const isTlFin  = role === 'finishing';
    const isTlQc   = role === 'qc';
    const isTlLog  = role === 'gudang';
    const isSales  = role === 'sales';
    const isTv     = role === 'tv';
    const isFloorTl = isTlProd || isTlFin || isTlQc || isTlLog;
    const isReadOnly = isSales || isTv;

    // Area produksi khusus TL Produksi (Woven / Flexo / Screen Print / Ultra Sonic / ALL)
    const prodArea = isTlProd ? normalizeAreaName(`${mesinTxt} ${prof.divisi || ''} ${prof.full_name || ''}`) : 'ALL';

    // Divisi tahap di langkah JO (jo.steps)
    const stepDivisi = isTlProd ? 'Produksi'
      : isTlFin ? 'Finishing'
      : isTlQc ? 'QC'
      : isTlLog ? 'Gudang'
      : (isMaster ? 'ALL' : '');

    // Label singkat untuk header & badge
    let badgeLabel = prof.full_name || 'Akun Aktif';
    if (isMaster) badgeLabel = 'Master (Semua Akses)';
    else if (isPpicAdmin) badgeLabel = 'PPIC Admin (Input JO)';
    else if (isPpicMaterial) badgeLabel = 'PPIC Produksi (Cek Material)';
    else if (isTlProd) badgeLabel = prodArea === 'ALL' ? 'TL Produksi' : `TL Produksi · ${prodArea}`;
    else if (isTlFin) badgeLabel = 'TL Finishing';
    else if (isTlQc) badgeLabel = 'TL QC';
    else if (isTlLog) badgeLabel = 'TL Logistik / Gudang';
    else if (isSales) badgeLabel = 'Sales / CS (Baca-Saja)';
    else if (isTv) badgeLabel = 'TV Display (Baca-Saja)';

    return {
      role,
      isMaster,
      isPpicAdmin,
      isPpicMaterial,
      isTlProd,
      isTlFin,
      isTlQc,
      isTlLog,
      isSales,
      isTv,
      isFloorTl,
      isReadOnly,
      prodArea,
      stepDivisi,
      badgeLabel,

      // Hak aksi spesifik
      canInputJo: isMaster || isPpicAdmin,
      canCheckMaterial: isMaster || isPpicMaterial,
      canEditFormula: isMaster || isPpicMaterial,
      canMoveMachine: isMaster || isTlProd,
      canUseHpScan: isMaster || isFloorTl || isPpicMaterial,
      // Apakah boleh melihat semua kolom di Papan Produksi?
      canSeeAllBoard: isMaster || isPpicAdmin || isPpicMaterial || role === 'tv' || role === 'sales',
      // Apakah boleh mengubah status tahap (Mulai / Selesai / Berhenti) untuk step tertentu?
      canUpdateStep(jo, step) {
        if (isMaster) return true;
        if (!isFloorTl || !step) return false;
        if (step.divisi !== stepDivisi) return false;
        if (isTlProd && prodArea !== 'ALL') {
          return PP.detectArea(jo) === prodArea;
        }
        return true;
      },
      // Apakah JO ini termasuk lingkup tampilan TL ini?
      joInMyScope(jo) {
        if (!jo) return false;
        if (this.canSeeAllBoard) return true;
        if (isTlProd) {
          const areaOk = prodArea === 'ALL' || PP.detectArea(jo) === prodArea;
          const hasProd = Array.isArray(jo.steps) && jo.steps.some(s => s.divisi === 'Produksi');
          return areaOk && hasProd;
        }
        if (isTlFin) return Array.isArray(jo.steps) && jo.steps.some(s => s.divisi === 'Finishing');
        if (isTlQc)  return Array.isArray(jo.steps) && jo.steps.some(s => s.divisi === 'QC');
        if (isTlLog) return Array.isArray(jo.steps) && jo.steps.some(s => s.divisi === 'Gudang');
        return true;
      }
    };
  }

  window.PTBAL_ACCESS = { getAccess, normalizeAreaName };

  // ------------------------------------------------------------
  // 3. ATUR MENU YANG TAMPIL PER PERAN (LAPTOP)
  // ------------------------------------------------------------
  const origGetAllowedMenus = window.getAllowedMenus;
  window.getAllowedMenus = function getAllowedMenusV8() {
    const acc = getAccess();
    if (acc.isMaster) return ['dashboard', 'papan', 'jadwal', 'input', 'kelengkapan', 'antrean', 'histori', 'laporan', 'akun', 'hp'];
    if (acc.isPpicAdmin) return ['input', 'dashboard', 'papan', 'jadwal', 'kelengkapan', 'histori', 'laporan', 'akun'];
    if (acc.isPpicMaterial) return ['kelengkapan', 'dashboard', 'papan', 'jadwal', 'antrean', 'histori', 'laporan', 'akun', 'hp'];
    if (acc.isTlProd) return ['papan', 'jadwal', 'antrean', 'histori', 'hp', 'akun'];
    if (acc.isTlFin || acc.isTlQc || acc.isTlLog) return ['papan', 'jadwal', 'histori', 'hp', 'akun'];
    if (acc.isSales) return ['dashboard', 'papan', 'jadwal', 'antrean', 'histori'];
    if (acc.isTv) return ['papan'];
    return typeof origGetAllowedMenus === 'function' ? origGetAllowedMenus() : ['dashboard'];
  };

  // ------------------------------------------------------------
  // 4. FILTER PAPAN PRODUKSI DI LAPTOP PER DIVISI TL
  // ------------------------------------------------------------
  const origRenderPapan = window.renderPapan;
  window.renderPapan = function renderPapanPerDivisi(el) {
    syncWovenMachinesFromState();
    const acc = getAccess();

    // Simpan salinan lengkap PP.AREAS agar bisa dikembalikan setelah render
    const allAreas = PP.AREAS.slice();
    PP.AREAS_LENGKAP = allAreas; // pemetaan JO -> mesin tetap memakai daftar lengkap

    // Jika TL Produksi area tertentu (mis. Woven), hanya tampilkan kolom areanya
    if (acc.isTlProd && acc.prodArea !== 'ALL') {
      PP.AREAS = allAreas.filter(a => a.id === acc.prodArea);
    } else if (acc.isTlFin) {
      PP.AREAS = allAreas.filter(a => a.id === 'Hot Cut & Fold' || a.id === 'Ultra Sonic');
    } else if (acc.isTlQc || acc.isTlLog) {
      PP.AREAS = [];
    }

    // Jika TL membuka papan, pastikan hanya JO miliknya yang ikut dihitung di antrean
    const origJos = state.jos;
    if (acc.isFloorTl) {
      state.jos = (Array.isArray(origJos) ? origJos : []).filter(j => acc.joInMyScope(j));
    }

    try {
      if (typeof origRenderPapan === 'function') origRenderPapan(el);
    } finally {
      PP.AREAS = allAreas;
      PP.AREAS_LENGKAP = null;
      state.jos = origJos;
    }

    if (!el) return;

    // Di halaman Detail Mesin, sembunyikan tombol Ubah Rumus jika bukan haknya
    if (state.ppView === 'DETAIL') {
      if (!acc.canEditFormula) {
        const bDetRumus = el.querySelector('#ppDetailRumus');
        if (bDetRumus) bDetRumus.style.display = 'none';
      }
      return;
    }

    // Sembunyikan tombol Ubah Rumus & matikan klik kartu KPI Kapasitas Shift jika bukan haknya
    if (!acc.canEditFormula) {
      const bRumus = el.querySelector('#ppBtnRumus');
      if (bRumus) bRumus.style.display = 'none';

      const bRumusKpi = el.querySelector('#ppBtnRumusKpi');
      if (bRumusKpi) {
        bRumusKpi.onclick = null;
        bRumusKpi.style.cursor = 'default';
        bRumusKpi.setAttribute('aria-disabled', 'true');
      }
    }
    if (!acc.canCheckMaterial && !acc.isPpicAdmin) {
      const bKel = el.querySelector('#ppGoKelengkapan');
      if (bKel) bKel.style.display = 'none';
    }

    // Di papan utama, sembunyikan kolom yang bukan bagian TL ini
    const board = el.querySelector('.pp-board');
    if (board && acc.isFloorTl) {
      const joCols = board.querySelectorAll('.pp-col-jo');
      joCols.forEach(col => {
        const title = (col.querySelector('.pp-col-title')?.textContent || '').toLowerCase();
        const isAntre = title.includes('antre');
        const isQc    = title.includes('quality') || title.includes('qc');
        const isLog   = title.includes('logistik') || title.includes('packing');

        if (acc.isTlProd && (isQc || isLog)) col.remove();
        if (acc.isTlFin && (isAntre || isQc || isLog)) col.remove();
        if (acc.isTlQc && !isQc) col.remove();
        if (acc.isTlLog && !isLog) col.remove();
      });

      // Tambahkan info peran di atas papan agar TL langsung paham tampilannya
      const headSub = el.querySelector('.pp-subline');
      if (headSub) {
        headSub.innerHTML = `<span class="v8-role-pill">${esc(acc.badgeLabel)}</span> · Menampilkan khusus antrean &amp; pekerjaan bagian Anda`;
      }
    } else if (acc.isPpicAdmin || acc.isPpicMaterial) {
      const headSub = el.querySelector('.pp-subline');
      if (headSub) {
        headSub.innerHTML = `<span class="v8-role-pill">${esc(acc.badgeLabel)}</span> · Mode Pantau Seluruh Produksi (Konfirmasi dilakukan TL masing-masing divisi)`;
      }
    } else if (acc.isReadOnly) {
      const headSub = el.querySelector('.pp-subline');
      if (headSub) {
        headSub.innerHTML = `<span class="v8-role-pill">${esc(acc.badgeLabel)}</span> · Mode Pantau Baca-Saja (Tidak dapat mengubah data)`;
      }
    }
  };

  // ------------------------------------------------------------
  // 5. KUNCI TOMBOL AKSI DI MODAL DETAIL JO (LAPTOP)
  // ------------------------------------------------------------
  const origOpenJoModal = PP.openJoDetailModal;
  PP.openJoDetailModal = function openJoModalGuarded(joNo, boardEl) {
    if (typeof origOpenJoModal === 'function') origOpenJoModal(joNo, boardEl);

    const acc = getAccess();
    if (acc.isMaster) return;

    const jo = (state.jos || []).find(j => j.job_order_no === joNo);
    if (!jo) return;

    const modal = document.getElementById('modalBox');
    if (!modal) return;

    // Kunci pindah mesin jika bukan Master / TL Produksi
    if (!acc.canMoveMachine) {
      const selM = modal.querySelector('#ppSelMesin');
      const btnM = modal.querySelector('#ppBtnPindahM');
      if (selM) selM.disabled = true;
      if (btnM) btnM.style.display = 'none';
    }

    // Cek apakah tahap yang sedang berjalan adalah hak akun ini
    const curIdx = PP.getCurStepIdx ? PP.getCurStepIdx(jo) : -1;
    const curStep = curIdx >= 0 ? jo.steps[curIdx] : null;
    const allowedAct = !jo.terkirim && acc.canUpdateStep(jo, curStep);

    const bar = modal.querySelector('.pp-confirm-bar');
    const bolehLanjutkan = curStep && curStep.status === 'BERHENTI' && PP.bolehLanjut();
    if (bar && !allowedAct && !bolehLanjutkan && !jo.terkirim) {
      const curNama = curStep ? (curStep.divisi === 'Gudang' ? 'TL Logistik' : `TL ${curStep.divisi}`) : 'Tahap berikutnya';
      bar.innerHTML = `
        <div class="v8-readonly-note">
          <strong>Mode Pantau (${esc(acc.badgeLabel)})</strong><br>
          Tahap saat ini hanya dapat dikonfirmasi oleh <strong>${esc(curNama)}</strong> atau Master Account.
        </div>`;
    }
  };

  // ------------------------------------------------------------
  // 6. KUNCI TOMBOL CEK KELENGKAPAN MATERIAL KHUSUS PPIC MATERIAL & MASTER
  // ------------------------------------------------------------
  const origBukaKel = window.bukaModalDetailKelengkapan;
  if (typeof origBukaKel === 'function') {
    window.bukaModalDetailKelengkapan = function bukaKelGuarded(joNo) {
      origBukaKel(joNo);
      const acc = getAccess();
      if (acc.canCheckMaterial) return;

      // Cari di wadah modal kelengkapan (.kel-modal-backdrop) maupun modal standar (#modalBox)
      const modal = document.querySelector('.kel-modal-backdrop') || document.getElementById('modalBox');
      if (!modal) return;

      const btnReady = modal.querySelector('#kelBtnAskReady');
      const btnHold = modal.querySelector('#kelBtnHold');
      const btnYesReady = modal.querySelector('#kelBtnYesReady');
      if (btnReady) btnReady.remove();
      if (btnHold) btnHold.remove();
      if (btnYesReady) btnYesReady.remove();

      const foot = modal.querySelector('.kel-det-foot') || modal.querySelector('.kel-modal-actions');
      if (foot && !foot.querySelector('.v8-readonly-note')) {
        const note = document.createElement('div');
        note.className = 'v8-readonly-note';
        note.style.marginRight = 'auto';
        note.innerHTML = `Hanya <strong>PPIC Material</strong> atau Master yang bisa mengubah status kesiapan material.`;
        foot.prepend(note);
      }
    };
  }
})();