'use strict';

// ============================================================
// 18B. MODE HP RAMAH ORANG TUA & TL DIVISI (V8 - CLEAN SVG)
//      - Tanpa emoji: seluruh ikon menggunakan SVG garis bersih
//      - Bar navigasi bawah modern (Tugas | Scan JO | Akun)
//      - Khusus PPIC Material: Cek Kesiapan Material di HP
//      - Khusus Master: Simulasi semua Divisi & Area langsung di HP
// ============================================================

(function initModeHpRamahTl() {
  const HP_STATE = {
    view: 'list',      // 'list' | 'detail' | 'search' | 'akun'
    tab: 'antre',      // 'antre' | 'kerja' | 'selesai'
    searchQ: '',
    activeJo: '',
    masterDiv: 'Produksi',
    masterArea: 'ALL'
  };

  // Helper ikon SVG bersih (konsisten dengan tema PT BAL)
  const svg = (inner, size = 20) =>
    `<svg class="v8-ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;

  const ICO = {
    bell:   svg('<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>', 19),
    scan:   svg('<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M7 12h10"/>', 24),
    scanSm: svg('<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M7 12h10"/>', 20),
    search: svg('<circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/>', 22),
    list:   svg('<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>', 21),
    user:   svg('<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>', 21),
    back:   svg('<polyline points="15 18 9 12 15 6"/>', 18),
    play:   svg('<polygon points="6 4 20 12 6 20 6 4"/>', 18),
    check:  svg('<path d="M20 6L9 17l-5-5"/>', 19),
    alert:  svg('<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>', 19),
    stop:   svg('<rect x="6" y="6" width="12" height="12" rx="2"/>', 18),
    clock:  svg('<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>', 18),
    logout: svg('<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>', 18)
  };

  function getHpContext() {
    const acc = window.PTBAL_ACCESS ? window.PTBAL_ACCESS.getAccess() : { isMaster: true };
    const prof = state.userProfile || {};

    if (acc.isMaster) {
      return {
        acc,
        nama: prof.full_name || 'Master Account',
        mode: HP_STATE.masterDiv === 'Material' ? 'MATERIAL' : 'TL',
        divisi: HP_STATE.masterDiv === 'Material' ? 'Material' : HP_STATE.masterDiv,
        area: HP_STATE.masterDiv === 'Produksi' ? HP_STATE.masterArea : 'ALL',
        label: HP_STATE.masterDiv === 'Material'
          ? 'Master · Cek Material'
          : (HP_STATE.masterDiv === 'Produksi' && HP_STATE.masterArea !== 'ALL'
            ? `Master · TL ${HP_STATE.masterArea}`
            : `Master · TL ${HP_STATE.masterDiv}`)
      };
    }

    if (acc.isPpicMaterial) return { acc, nama: prof.full_name || 'PPIC Material', mode: 'MATERIAL', divisi: 'Material', area: 'ALL', label: 'Cek Kesiapan Material' };
    if (acc.isPpicAdmin)    return { acc, nama: prof.full_name || 'PPIC Admin', mode: 'ADMIN_INFO', divisi: 'PPIC Admin', area: 'ALL', label: 'PPIC Admin (Input di Laptop)' };
    if (acc.isTlProd) {
      return {
        acc,
        nama: prof.full_name || 'TL Produksi',
        mode: 'TL',
        divisi: 'Produksi',
        area: acc.prodArea || 'ALL',
        label: acc.prodArea && acc.prodArea !== 'ALL' ? `TL Produksi · ${acc.prodArea}` : 'TL Produksi'
      };
    }
    if (acc.isTlFin) return { acc, nama: prof.full_name || 'TL Finishing', mode: 'TL', divisi: 'Finishing', area: 'ALL', label: 'TL Finishing (Hot Cut & Fold)' };
    if (acc.isTlQc)  return { acc, nama: prof.full_name || 'TL QC', mode: 'TL', divisi: 'QC', area: 'ALL', label: 'TL Quality Control (QC)' };
    if (acc.isTlLog) return { acc, nama: prof.full_name || 'TL Logistik', mode: 'TL', divisi: 'Gudang', area: 'ALL', label: 'TL Logistik / Packing' };

    return { acc, nama: prof.full_name || 'Pengguna', mode: 'READONLY', divisi: '-', area: 'ALL', label: 'Mode Pantau' };
  }

  function stepOf(jo, divisi) {
    return (Array.isArray(jo.steps) ? jo.steps : []).find(s => s.divisi === divisi);
  }

  function joMatchArea(jo, area) {
    if (!area || area === 'ALL') return true;
    const det = (window.PP && PP.detectArea) ? PP.detectArea(jo) : (jo.area || '');
    return det === area;
  }

  function getHpLists(ctx) {
    const all = Array.isArray(state.jos) ? state.jos : [];
    if (ctx.mode === 'MATERIAL') {
      return {
        antre: all.filter(j => !j.terkirim && j.readiness === 'BELUM_DICEK'),
        kerja: all.filter(j => !j.terkirim && j.readiness === 'TAHAN'),
        selesai: all.filter(j => j.readiness === 'SIAP').slice(0, 30)
      };
    }

    const antre = [], kerja = [], selesai = [];
    all.forEach(j => {
      if (ctx.divisi === 'Produksi' && !joMatchArea(j, ctx.area)) return;
      const steps = Array.isArray(j.steps) ? j.steps : [];
      const idx = steps.findIndex(s => s.divisi === ctx.divisi);
      if (idx < 0) return;
      const st = steps[idx];

      if (st.status === 'SELESAI' || j.terkirim) {
        selesai.push(j);
        return;
      }
      if (ctx.divisi === 'Produksi' && j.readiness !== 'SIAP') return;
      const prevOk = steps.slice(0, idx).every(x => x.status === 'SELESAI');
      if (!prevOk) return;

      if (st.status === 'DIKERJAKAN' || st.status === 'BERHENTI') kerja.push(j);
      else antre.push(j);
    });

    const sortByPrio = (a, b) =>
      calcPriority(a, state.priorityDays).localeCompare(calcPriority(b, state.priorityDays)) ||
      String(a.delivery_date || '').localeCompare(String(b.delivery_date || ''));

    antre.sort(sortByPrio);
    kerja.sort(sortByPrio);
    return { antre, kerja, selesai: selesai.slice(0, 30) };
  }

  function bukaJoDiHp(joNo, ctx) {
    const j = (state.jos || []).find(x => x.job_order_no === joNo);
    if (!j) { showToast('Nomor JO tidak ditemukan.'); return; }

    if (ctx.mode === 'MATERIAL') {
      HP_STATE.activeJo = j.job_order_no;
      HP_STATE.view = 'detail';
      render();
      return;
    }

    if (ctx.divisi === 'Produksi' && !joMatchArea(j, ctx.area)) {
      const det = (window.PP && PP.detectArea) ? PP.detectArea(j) : (j.area || '-');
      showToast(`JO ini untuk area ${det}, bukan ${ctx.area}.`);
      return;
    }

    const steps = Array.isArray(j.steps) ? j.steps : [];
    const idx = steps.findIndex(s => s.divisi === ctx.divisi);
    if (idx < 0) {
      showToast(`JO ${j.flight_no} tidak melewati bagian ${ctx.divisi}.`);
      return;
    }

    if (ctx.divisi === 'Produksi' && j.readiness !== 'SIAP') {
      addLog('SCAN DITOLAK', j.job_order_no, `Material belum siap saat discan di ${ctx.label}`, ctx.divisi);
      saveState();
      showToast(`Belum bisa dikerjakan: Material ${j.flight_no} belum SIAP.`);
      return;
    }

    const prevBelum = steps.slice(0, idx).find(s => s.status !== 'SELESAI');
    if (prevBelum) {
      addLog('SCAN DITOLAK', j.job_order_no, `Tahap ${prevBelum.divisi} belum selesai`, ctx.divisi);
      saveState();
      showToast(`Tunggu dulu: tahap ${prevBelum.divisi} untuk ${j.flight_no} belum selesai.`);
      return;
    }

    HP_STATE.activeJo = j.job_order_no;
    HP_STATE.view = 'detail';
    render();
  }

  function konfirmasiBesar(judul, pesan, teksBtn, warnaCls, onOk) {
    openModal(`
      <div class="v8-cfm">
        <h2 style="margin:0 0 8px;font-size:20px;color:#231A20">${esc(judul)}</h2>
        <div style="font-size:15px;line-height:1.5;color:#4B3E44;margin-bottom:18px">${pesan}</div>
        <div class="v8-cfm-btns">
          <button type="button" class="v8-hp-btn is-outline" id="v8CfmNo">Batal</button>
          <button type="button" class="v8-hp-btn ${warnaCls}" id="v8CfmYes">${esc(teksBtn)}</button>
        </div>
      </div>
    `);
    document.getElementById('v8CfmNo').onclick = closeModal;
    document.getElementById('v8CfmYes').onclick = () => { closeModal(); onOk(); };
  }

  function jalankanAksiStep(j, ctx, aksi) {
    const st = stepOf(j, ctx.divisi);
    const jam = nowTime();

    if (aksi === 'MAT_SIAP') {
      konfirmasiBesar(
        'Konfirmasi Material Siap?',
        `Flight <strong>${esc(j.flight_no)}</strong> (${esc(j.job_order_no)}) akan masuk ke antrean produksi.`,
        'YA, MATERIAL SIAP', 'is-ok',
        () => {
          captureUndo();
          j.readiness = 'SIAP';
          j.hold_reason = '';
          j.hold_note = '';
          addLog('MATERIAL SIAP (HP)', j.job_order_no, `Dikonfirmasi siap via HP oleh ${ctx.nama}`, 'PPIC');
          saveState();
          HP_STATE.view = 'list';
          render();
          showToast(`${j.flight_no} ditandai MATERIAL SIAP!`, true);
        }
      );
      return;
    }

    if (aksi === 'MAT_TAHAN') {
      const alasan = prompt('Tulis kendala material (contoh: Bahan belum datang / Plat belum jadi):', HOLD_REASONS[0] || 'Bahan belum siap');
      if (!alasan) return;
      captureUndo();
      j.readiness = 'TAHAN';
      j.hold_reason = alasan.trim();
      addLog('TAHAN MATERIAL (HP)', j.job_order_no, `Ditahan via HP: ${alasan.trim()}`, 'PPIC');
      saveState();
      HP_STATE.view = 'list';
      render();
      showToast(`${j.flight_no} ditandai DITAHAN.`, true);
      return;
    }

    if (!st) return;

    if (aksi === 'MULAI' || aksi === 'LANJUT') {
      captureUndo();
      st.status = 'DIKERJAKAN';
      st.mulaiJam = st.started_at = jam;
      st.stopReason = st.stop_reason = '';
      addLog(aksi === 'MULAI' ? 'MULAI KERJA' : 'LANJUT KERJA', j.job_order_no, `${ctx.label} mulai mengerjakan.`, ctx.divisi);
      saveState();
      render();
      showToast(`${j.flight_no} sekarang DIKERJAKAN.`, true);
      return;
    }

    if (aksi === 'STOP') {
      openModal(`
        <div class="v8-cfm">
          <h2 class="v8-title-row" style="margin:0 0 8px;font-size:20px;color:#991B1B">${ICO.alert} <span>Lapor Ada Kendala</span></h2>
          <div style="font-size:14px;margin-bottom:10px">Pilih atau ketik penyebab berhenti untuk <strong>${esc(j.flight_no)}</strong>:</div>
          <div class="v8-reason-list">
            ${(STOP_REASONS || ['Mesin trouble', 'Bahan habis']).map(r => `
              <button type="button" class="v8-reason-chip" data-rsn="${esc(r)}">${esc(r)}</button>
            `).join('')}
          </div>
          <input type="text" id="v8StopTxt" class="v8-big-inp" placeholder="Atau ketik kendala lainnya..." style="margin:10px 0 14px">
          <div class="v8-cfm-btns">
            <button type="button" class="v8-hp-btn is-outline" id="v8StopCancel">Batal</button>
            <button type="button" class="v8-hp-btn is-warn" id="v8StopSave">SIMPAN KENDALA</button>
          </div>
        </div>
      `);
      const inp = document.getElementById('v8StopTxt');
      document.querySelectorAll('[data-rsn]').forEach(b => { b.onclick = () => { inp.value = b.dataset.rsn; }; });
      document.getElementById('v8StopCancel').onclick = closeModal;
      document.getElementById('v8StopSave').onclick = () => {
        const alasan = (inp.value || '').trim() || 'Kendala di lapangan';
        closeModal();
        captureUndo();
        st.status = 'BERHENTI';
        st.stopReason = st.stop_reason = alasan;
        addLog('BERHENTI', j.job_order_no, `${ctx.label}: ${alasan}`, ctx.divisi);
        saveState();
        render();
        showToast(`${j.flight_no} dilaporkan BERHENTI.`, true);
      };
      return;
    }

    if (aksi === 'SELESAI' || aksi === 'KIRIM') {
      const isLog = ctx.divisi === 'Gudang';
      openModal(`
        <div class="v8-cfm">
          <h2 class="v8-title-row" style="margin:0 0 8px;font-size:20px;color:#166534">${ICO.check} <span>${isLog ? 'Konfirmasi Kirim Customer' : 'Selesai Tahap ' + esc(ctx.divisi)}</span></h2>
          <div style="font-size:14px;margin-bottom:12px">
            Flight <strong>${esc(j.flight_no)}</strong> · Target <strong>${fmtNum(j.qty_produksi)} pcs</strong>
          </div>
          <label class="v8-lbl">Jumlah Hasil Baik (pcs):</label>
          <input type="number" id="v8QtyBaik" class="v8-big-inp tnum" value="${j.qty_produksi || 0}" min="0" inputmode="numeric">
          <label class="v8-lbl" style="margin-top:10px">Jumlah Reject / Rusak (isi 0 jika tidak ada):</label>
          <input type="number" id="v8QtyRej" class="v8-big-inp tnum" value="0" min="0" inputmode="numeric">
          <div class="v8-cfm-btns" style="margin-top:16px">
            <button type="button" class="v8-hp-btn is-outline" id="v8DoneCancel">Batal</button>
            <button type="button" class="v8-hp-btn is-ok" id="v8DoneOk">YA, SELESAI</button>
          </div>
        </div>
      `);
      document.getElementById('v8DoneCancel').onclick = closeModal;
      document.getElementById('v8DoneOk').onclick = () => {
        const baik = Math.max(0, Number(document.getElementById('v8QtyBaik').value) || 0);
        const rej  = Math.max(0, Number(document.getElementById('v8QtyRej').value) || 0);
        closeModal();
        captureUndo();
        st.status = 'SELESAI';
        st.qtyBaik = st.qty_baik = baik;
        st.qtyReject = st.qty_reject = rej;
        st.selesaiJam = st.finished_at = jam;
        j.qty_baik_akhir = baik;
        j.qty_reject_akhir = (Number(j.qty_reject_akhir) || 0) + rej;

        const semuaSelesai = (j.steps || []).every(x => x.status === 'SELESAI');
        if (isLog || semuaSelesai) {
          j.gudang_diterima = true;
          j.terkirim = true;
          addLog('TERKIRIM (HP)', j.job_order_no, `Dikirim ${fmtNum(baik)} pcs (Reject ${fmtNum(rej)}) oleh ${ctx.nama}`, ctx.divisi);
          showToast(`${j.flight_no} SELESAI & TERKIRIM!`, true);
        } else {
          const nextSt = (j.steps || []).find(x => x.status !== 'SELESAI');
          addLog('SELESAI TAHAP (HP)', j.job_order_no, `${ctx.label} selesai (${fmtNum(baik)} pcs) -> lanjut ${nextSt ? nextSt.divisi : 'berikutnya'}`, ctx.divisi);
          showToast(`${j.flight_no} selesai di ${ctx.divisi}!`, true);
        }
        saveState();
        HP_STATE.view = 'list';
        render();
      };
    }
  }

  window.renderHp = function renderHpRamahV8(el) {
    const ctx = getHpContext();
    const lists = getHpLists(ctx);

    const masterSwitcher = ctx.acc.isMaster ? `
      <div class="v8-master-bar">
        <span>Simulasi TL:</span>
        <select id="v8MasterDivSel">
          <option value="Material" ${HP_STATE.masterDiv === 'Material' ? 'selected' : ''}>Cek Material</option>
          <option value="Produksi" ${HP_STATE.masterDiv === 'Produksi' ? 'selected' : ''}>TL Produksi</option>
          <option value="Finishing" ${HP_STATE.masterDiv === 'Finishing' ? 'selected' : ''}>TL Finishing</option>
          <option value="QC" ${HP_STATE.masterDiv === 'QC' ? 'selected' : ''}>TL QC</option>
          <option value="Gudang" ${HP_STATE.masterDiv === 'Gudang' ? 'selected' : ''}>TL Logistik</option>
        </select>
        ${HP_STATE.masterDiv === 'Produksi' ? `
          <select id="v8MasterAreaSel">
            <option value="ALL" ${HP_STATE.masterArea === 'ALL' ? 'selected' : ''}>Semua Area</option>
            <option value="Woven" ${HP_STATE.masterArea === 'Woven' ? 'selected' : ''}>Woven</option>
            <option value="Flexo" ${HP_STATE.masterArea === 'Flexo' ? 'selected' : ''}>Flexo</option>
            <option value="Screen Print" ${HP_STATE.masterArea === 'Screen Print' ? 'selected' : ''}>Screen Print</option>
            <option value="Ultra Sonic" ${HP_STATE.masterArea === 'Ultra Sonic' ? 'selected' : ''}>Ultra Sonic</option>
          </select>` : ''}
      </div>` : '';

    const renderKartuHp = (j) => {
      const p = calcPriority(j, state.priorityDays);
      const late = !j.terkirim && isLate(j);
      const st = stepOf(j, ctx.divisi);
      const statusTxt = ctx.mode === 'MATERIAL'
        ? (j.readiness === 'SIAP' ? 'Siap' : j.readiness === 'TAHAN' ? 'Ditahan' : 'Perlu Cek')
        : (j.terkirim ? 'Terkirim' : st ? st.status : '-');

      return `
        <button type="button" class="v8-jo-card bl-${p}" data-hp-open="${esc(j.job_order_no)}">
          <div class="v8-jo-top">
            <span class="v8-jo-fl tnum">${esc(j.flight_no || 'TANPA FLIGHT')}</span>
            <span class="pp-p pp-${p}">${p}</span>
          </div>
          <div class="v8-jo-no tnum">${esc(j.job_order_no)}</div>
          <div class="v8-jo-cu">${esc(j.customer_name || '-')}</div>
          <div class="v8-jo-item">${esc(j.item_name || '-')}</div>
          <div class="v8-jo-foot">
            <strong class="tnum">${fmtNum(j.qty_produksi)} pcs</strong>
            <span class="tnum ${late ? 'is-late' : ''}">Kirim: ${fmtDate(j.delivery_date)}</span>
            <span class="v8-st-tag">${esc(statusTxt)}</span>
          </div>
        </button>`;
    };

    let bodyHtml = '';

    if (ctx.mode === 'ADMIN_INFO') {
      bodyHtml = `
        <div class="v8-info-card">
          <h3>Akun PPIC Admin</h3>
          <p>Tugas PPIC Admin adalah menginput data JO baru di <strong>Laptop / Komputer</strong>. Konfirmasi lapangan di HP dilakukan oleh masing-masing TL divisi.</p>
        </div>`;
    } else if (HP_STATE.view === 'detail') {
      const j = (state.jos || []).find(x => x.job_order_no === HP_STATE.activeJo);
      if (!j) {
        HP_STATE.view = 'list';
        return renderHpRamahV8(el);
      }
      const st = stepOf(j, ctx.divisi);
      const p = calcPriority(j, state.priorityDays);

      let aksiHtml = '';
      if (ctx.mode === 'MATERIAL') {
        if (j.readiness !== 'SIAP') {
          aksiHtml = `
            <button type="button" class="v8-hp-btn is-ok" data-hp-act="MAT_SIAP">${ICO.check} <span>KONFIRMASI MATERIAL SIAP</span></button>
            <button type="button" class="v8-hp-btn is-warn" data-hp-act="MAT_TAHAN">${ICO.alert} <span>ADA KENDALA / TAHAN</span></button>`;
        } else {
          aksiHtml = `<div class="v8-done-banner">${ICO.check} <span>Material JO ini sudah berstatus SIAP.</span></div>`;
        }
      } else if (st && !j.terkirim) {
        if (ctx.divisi === 'Gudang') {
          aksiHtml = `<button type="button" class="v8-hp-btn is-ok" data-hp-act="KIRIM">${ICO.check} <span>KONFIRMASI KIRIM CUSTOMER</span></button>`;
        } else if (st.status === 'MENUNGGU') {
          aksiHtml = `<button type="button" class="v8-hp-btn is-red" data-hp-act="MULAI">${ICO.play} <span>MULAI KERJAKAN</span></button>`;
        } else if (st.status === 'DIKERJAKAN') {
          aksiHtml = `
            <div class="v8-run-banner">${ICO.clock} <span>Sedang dikerjakan sejak ${esc(st.mulaiJam || st.started_at || 'tadi')}</span></div>
            <button type="button" class="v8-hp-btn is-ok" data-hp-act="SELESAI">${ICO.check} <span>SELESAI / SERAH TAHAP BERIKUTNYA</span></button>
            <button type="button" class="v8-hp-btn is-warn" data-hp-act="STOP">${ICO.stop} <span>ADA MASALAH (BERHENTI)</span></button>`;
        } else if (st.status === 'BERHENTI') {
          aksiHtml = `
            <div class="v8-stop-banner">${ICO.alert} <span>BERHENTI: ${esc(st.stopReason || st.stop_reason || 'Ada kendala')}</span></div>
            <button type="button" class="v8-hp-btn is-red" data-hp-act="LANJUT">${ICO.play} <span>LANJUTKAN KERJA</span></button>`;
        } else {
          aksiHtml = `<div class="v8-done-banner">${ICO.check} <span>Tahap ${esc(ctx.divisi)} sudah SELESAI.</span></div>`;
        }
      } else {
        aksiHtml = `<div class="v8-done-banner">${ICO.check} <span>JO ini sudah selesai &amp; terkirim.</span></div>`;
      }

      bodyHtml = `
        <button type="button" class="v8-back-btn" id="v8HpBack">${ICO.back} <span>Kembali ke Daftar</span></button>
        <div class="v8-detail-card">
          <div class="v8-jo-top">
            <span class="v8-detail-fl tnum">${esc(j.flight_no || '-')}</span>
            <span class="pp-p pp-${p}">${p}</span>
          </div>
          <div class="v8-detail-no tnum">${esc(j.job_order_no)}</div>
          <div class="v8-detail-row"><span>Customer</span><strong>${esc(j.customer_name || '-')}</strong></div>
          <div class="v8-detail-row"><span>Barang / Item</span><strong>${esc(j.item_name || '-')}</strong></div>
          <div class="v8-detail-row"><span>Jumlah Target</span><strong class="tnum">${fmtNum(j.qty_produksi)} pcs</strong></div>
          <div class="v8-detail-row"><span>Mesin / Area</span><strong>${esc(j.mesin || j.area || '-')}</strong></div>
          <div class="v8-detail-row"><span>Tenggat Kirim</span><strong class="tnum">${fmtDate(j.delivery_date)}</strong></div>
          <div class="route-pills" style="margin-top:10px">
            ${(j.steps || []).map(s => `<span class="r-pill ${s.status === 'SELESAI' ? 'done' : (s.divisi === ctx.divisi ? 'now' : 'lock')}">${esc(s.divisi === 'Gudang' ? 'Logistik' : s.divisi)}</span>`).join('')}
          </div>
        </div>
        <div class="v8-act-stack">${aksiHtml}</div>`;
    } else if (HP_STATE.view === 'search') {
      const q = HP_STATE.searchQ.trim().toLowerCase();
      const pool = [...lists.antre, ...lists.kerja, ...lists.selesai];
      const shown = q
        ? (state.jos || []).filter(j => !j.terkirim && (
            String(j.flight_no || '').toLowerCase().includes(q) ||
            String(j.job_order_no || '').toLowerCase().includes(q) ||
            String(j.customer_name || '').toLowerCase().includes(q)
          )).slice(0, 15)
        : pool.slice(0, 12);

      bodyHtml = `
        <button type="button" class="v8-back-btn" id="v8HpBack">${ICO.back} <span>Kembali ke Daftar</span></button>
        <div class="v8-search-card">
          <label class="v8-lbl" for="v8HpSearchInp">Ketik 4 angka terakhir Flight atau No. JO:</label>
          <input type="search" id="v8HpSearchInp" class="v8-big-inp" placeholder="Contoh: 0640 atau nama customer..." value="${esc(HP_STATE.searchQ)}">
          <button type="button" class="v8-hp-btn is-red" id="v8HpOpenScan2" style="margin-top:10px">
            ${ICO.scanSm} <span>Scan Foto Pojok Kanan Atas JO</span>
          </button>
        </div>
        <div class="v8-list-stack">
          ${shown.length ? shown.map(renderKartuHp).join('') : `<div class="empty-box">Tidak ada JO yang cocok.</div>`}
        </div>`;
    } else if (HP_STATE.view === 'akun') {
      const prof = state.userProfile || {};
      bodyHtml = `
        <div class="v8-detail-card">
          <h3 style="margin:0 0 8px">${esc(ctx.nama)}</h3>
          <div class="v8-detail-row"><span>Email</span><strong>${esc(prof.email || '-')}</strong></div>
          <div class="v8-detail-row"><span>Tugas / Bagian</span><strong>${esc(ctx.label)}</strong></div>
        </div>
        <button type="button" class="v8-hp-btn is-warn" id="v8HpLogout">${ICO.logout} <span>Keluar dari Akun</span></button>`;
    } else {
      const t1 = ctx.mode === 'MATERIAL' ? 'Belum Dicek' : 'Antrean';
      const t2 = ctx.mode === 'MATERIAL' ? 'Ditahan' : 'Dikerjakan';
      const t3 = ctx.mode === 'MATERIAL' ? 'Siap' : 'Selesai';
      const curList = lists[HP_STATE.tab] || [];

      bodyHtml = `
        <div class="v8-hero-btns">
          <button type="button" class="v8-hero-scan" id="v8HpOpenScan">
            <span class="v8-btn-ico-badge is-light">${ICO.scan}</span>
            <span>
              <strong>SCAN FOTO JO</strong>
              <small>Pojok kanan atas kertas JO</small>
            </span>
          </button>
          <button type="button" class="v8-hero-type" id="v8HpOpenSearch">
            <span class="v8-btn-ico-badge is-soft">${ICO.search}</span>
            <strong>Cari Nomor</strong>
          </button>
        </div>

        <div class="v8-hp-tabs">
          <button type="button" class="${HP_STATE.tab === 'antre' ? 'on' : ''}" data-hp-tab="antre">${t1} (${lists.antre.length})</button>
          <button type="button" class="${HP_STATE.tab === 'kerja' ? 'on' : ''}" data-hp-tab="kerja">${t2} (${lists.kerja.length})</button>
          <button type="button" class="${HP_STATE.tab === 'selesai' ? 'on' : ''}" data-hp-tab="selesai">${t3} (${lists.selesai.length})</button>
        </div>

        <div class="v8-list-stack">
          ${curList.length ? curList.map(renderKartuHp).join('') : `<div class="empty-box" style="padding:26px 14px;font-size:15px">Tidak ada JO di daftar ini.</div>`}
        </div>`;
    }

    el.innerHTML = `
      <div class="v8-hp-shell">
        <header class="v8-hp-hdr">
          <div class="v8-hp-hdr-top">
            <img src="${LOGO_URI}" alt="PT BAL">
            <button type="button" class="m-bell" id="v8HpBell" title="Notifikasi" aria-label="Notifikasi">
              ${ICO.bell}
              <span class="notif-dot js-notif-badge" style="display:${state.notifUnread > 0 ? 'inline-flex' : 'none'}">${state.notifUnread || 0}</span>
            </button>
          </div>
          <h2>${esc(ctx.label)}</h2>
          <div class="v8-hp-sub">${esc(ctx.nama)}</div>
          ${masterSwitcher}
        </header>

        <div class="v8-hp-body">${bodyHtml}</div>

        <nav class="v8-hp-nav" aria-label="Navigasi HP">
          <button type="button" class="v8-nav-item ${HP_STATE.view === 'list' || HP_STATE.view === 'detail' ? 'on' : ''}" data-hp-nav="list">
            <span class="v8-nav-pill">${ICO.list}</span>
            <span class="v8-nav-lbl">Tugas</span>
          </button>

          <button type="button" class="v8-nav-scan" data-hp-nav="scan" aria-label="Scan Foto JO">
            <span class="v8-nav-scan-fab">${ICO.scan}</span>
            <span class="v8-nav-lbl">Scan JO</span>
          </button>

          <button type="button" class="v8-nav-item ${HP_STATE.view === 'akun' ? 'on' : ''}" data-hp-nav="akun">
            <span class="v8-nav-pill">${ICO.user}</span>
            <span class="v8-nav-lbl">Akun</span>
          </button>
        </nav>
      </div>
    `;

    // ---- EVENT HANDLERS ----
    const bell = document.getElementById('v8HpBell');
    if (bell && typeof openNotifModal === 'function') bell.onclick = openNotifModal;

    const mDiv = document.getElementById('v8MasterDivSel');
    if (mDiv) mDiv.onchange = () => { HP_STATE.masterDiv = mDiv.value; HP_STATE.view = 'list'; render(); };
    const mArea = document.getElementById('v8MasterAreaSel');
    if (mArea) mArea.onchange = () => { HP_STATE.masterArea = mArea.value; HP_STATE.view = 'list'; render(); };

    const bukaScan = () => openJoScanModal('hp', joNo => bukaJoDiHp(joNo, ctx));
    const bScan1 = document.getElementById('v8HpOpenScan');
    if (bScan1) bScan1.onclick = bukaScan;
    const bScan2 = document.getElementById('v8HpOpenScan2');
    if (bScan2) bScan2.onclick = bukaScan;

    const bSearch = document.getElementById('v8HpOpenSearch');
    if (bSearch) bSearch.onclick = () => { HP_STATE.view = 'search'; render(); };

    const bBack = document.getElementById('v8HpBack');
    if (bBack) bBack.onclick = () => { HP_STATE.view = 'list'; render(); };

    const sInp = document.getElementById('v8HpSearchInp');
    if (sInp) {
      sInp.oninput = () => {
        const pos = sInp.selectionStart;
        HP_STATE.searchQ = sInp.value;
        render();
        const nxt = document.getElementById('v8HpSearchInp');
        if (nxt) { nxt.focus(); nxt.setSelectionRange(pos, pos); }
      };
    }

    el.querySelectorAll('[data-hp-tab]').forEach(b => {
      b.onclick = () => { HP_STATE.tab = b.dataset.hpTab; render(); };
    });

    el.querySelectorAll('[data-hp-open]').forEach(b => {
      b.onclick = () => bukaJoDiHp(b.dataset.hpOpen, ctx);
    });

    el.querySelectorAll('[data-hp-act]').forEach(b => {
      b.onclick = () => {
        const j = (state.jos || []).find(x => x.job_order_no === HP_STATE.activeJo);
        if (j) jalankanAksiStep(j, ctx, b.dataset.hpAct);
      };
    });

    el.querySelectorAll('[data-hp-nav]').forEach(b => {
      b.onclick = () => {
        const v = b.dataset.hpNav;
        if (v === 'scan') bukaScan();
        else { HP_STATE.view = v; render(); }
      };
    });

    const bOut = document.getElementById('v8HpLogout');
    if (bOut) {
      bOut.onclick = () => konfirmasiBesar(
        'Keluar dari Akun?',
        'Anda harus login ulang setelah keluar.',
        'Ya, Keluar', 'is-warn',
        () => {
          if (window.PTBAL_CLOUD && window.PTBAL_CLOUD.signOut) window.PTBAL_CLOUD.signOut();
          else showToast('Mode offline lokal.');
        }
      );
    }
  };
})();