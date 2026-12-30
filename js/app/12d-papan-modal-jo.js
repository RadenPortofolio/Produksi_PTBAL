'use strict';

// ============================================================
// 12D. MODAL DETAIL JO & KONFIRMASI PRODUKSI LEWAT LAPTOP
// ============================================================

(function initPapanModalJo() {
  const PP = (window.PP = window.PP || {});

  PP.openJoDetailModal = function openJoDetailModal(joNo, boardEl) {
    const jo = (state.jos || []).find(j => j.job_order_no === joNo);
    if (!jo || typeof openModal !== 'function') return;

    const p = PP.safePrio(jo);
    const dur = PP.hitungDurasiJo(jo);
    const late = PP.safeLate(jo);
    const steps = Array.isArray(jo.steps) ? jo.steps : [];
    const curIdx = PP.getCurStepIdx(jo);
    const curStep = curIdx >= 0 ? steps[curIdx] : null;
    const isLastStep = curIdx === steps.length - 1;

    const items = (Array.isArray(jo.items) && jo.items.length)
      ? jo.items
      : [{ code: jo.item_code || '-', name: jo.item_name || '-', size: jo.size_spec || '-', qty: jo.qty_produksi || 0 }];

    const itemsRows = items.map((it, i) => `
      <tr>
        <td class="pp-tnum">${i + 1}</td>
        <td class="pp-tnum"><strong>${PP.safeEsc(it.code || '-')}</strong></td>
        <td style="max-width:220px"><div class="pp-clamp-2" title="${PP.safeEsc(it.name || '-')}">${PP.safeEsc(it.name || '-')}</div></td>
        <td class="pp-tnum" style="white-space:nowrap">${PP.safeEsc(it.size || jo.size_spec || '-')}</td>
        <td class="pp-tnum" style="text-align:right;font-weight:700">${PP.safeNum(it.qty)}</td>
      </tr>`).join('');

    const stepsHtml = steps.map((st, idx) => {
      const cls = st.status === 'SELESAI' ? 'done' : st.status === 'BERHENTI' ? 'stop' : idx === curIdx ? 'now' : '';
      const ikon = st.status === 'SELESAI' ? '✓ ' : st.status === 'BERHENTI' ? '■ ' : idx === curIdx ? '● ' : '';
      const nama = st.divisi === 'Gudang' ? 'Logistik / Packing' : (st.detail || st.label || st.divisi);
      return `<span class="pp-step-pill ${cls}">${ikon}${PP.safeEsc(nama)}</span>`;
    }).join('<span style="color:#9CA3AF;font-size:11px">→</span>');

    // Tahap Finishing hanya bisa ke mesin finishing, tahap cetak hanya ke mesin cetak
    const curLoc = PP.resolveAreaMachine(jo);
    const isFin = !!curStep && curStep.divisi === 'Finishing';
    const allMachineOpts = PP.AREAS
      .filter(a => isFin ? (a.id === 'Hot Cut & Fold' || a.id === 'Ultra Sonic') : a.id === curLoc.area || (a.id !== 'Hot Cut & Fold' && a.id !== 'Ultra Sonic'))
      .flatMap(a => a.machines.map(m => `${a.id} - ${m}`));
    const pecahMesin = val => { const i = val.indexOf(' - '); return [val.slice(0, i), val.slice(i + 3)]; };
    const curMachVal = `${curLoc.area} - ${curLoc.machine}`;

    let confirmControlsHtml = '';
    if (jo.terkirim || !curStep) {
      confirmControlsHtml = `<div style="font-weight:700;color:#166534">✓ JO ini sudah selesai &amp; terkirim.</div>`;
    } else if (curStep.status === 'MENUNGGU') {
      const stepLabel = curStep.divisi === 'Gudang' ? 'Logistik / Packing' : (curStep.label || curStep.divisi);
      confirmControlsHtml = `
        <div class="pp-confirm-row">
          <div style="font-size:12.5px">
            <strong>Konfirmasi Tahap: ${PP.safeEsc(stepLabel)}</strong>
            <div style="font-size:11.5px;color:var(--bal-muted,#6E5D64)">Status saat ini: Menunggu dimulai di laptop</div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="btn btn-sm btn-primary" id="ppActMulai">▶ Mulai ${PP.safeEsc(stepLabel)}</button>
            ${isLastStep ? `<button type="button" class="btn btn-sm pp-btn-ok" id="ppActKirim">✓ Konfirmasi Terkirim</button>` : ''}
          </div>
        </div>`;
    } else if (curStep.status === 'DIKERJAKAN') {
      const stepLabel = curStep.divisi === 'Gudang' ? 'Logistik / Packing' : (curStep.label || curStep.divisi);
      const nextStep = steps[curIdx + 1];
      const nextLabel = nextStep ? (nextStep.divisi === 'Gudang' ? 'Logistik / Packing' : (nextStep.label || nextStep.divisi)) : 'Terkirim';
      confirmControlsHtml = `
        <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center">
          <label style="font-size:12px;font-weight:600;display:flex;align-items:center;gap:5px">
            Qty Baik:
            <input type="number" id="ppInpBaik" class="pp-input pp-tnum" value="${jo.qty_produksi || 0}" min="0" style="width:92px;height:32px">
          </label>
          <label style="font-size:12px;font-weight:600;display:flex;align-items:center;gap:5px">
            Reject:
            <input type="number" id="ppInpRej" class="pp-input pp-tnum" value="0" min="0" style="width:72px;height:32px">
          </label>
        </div>
        <div class="pp-confirm-row">
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="btn btn-sm pp-btn-danger" id="ppActStop">■ Hentikan (Kendala) JO</button>
            ${PP.idMesinSaatIni(jo) && PP.bolehLaporMesin(curLoc.area) ? `<button type="button" class="btn btn-sm pp-btn-danger" id="ppActStopMesin">■ Hentikan (Kendala) Mesin</button>` : ''}
          </div>
          <button type="button" class="btn btn-sm pp-btn-ok" id="ppActSelesai">
            ✓ Selesai ${PP.safeEsc(stepLabel)} → ${PP.safeEsc(nextLabel)}
          </button>
        </div>`;
    } else if (curStep.status === 'BERHENTI') {
      confirmControlsHtml = `
        <div class="pp-confirm-row">
          <div style="font-size:12.5px;color:#991B1B">
            <strong>■ Sedang Berhenti</strong>
            <div style="font-size:11.5px">${PP.safeEsc(curStep.stop_reason || curStep.stopReason || 'Ada kendala')}</div>
          </div>
          ${PP.bolehLanjut() ? `<button type="button" class="btn btn-sm btn-primary" id="ppActLanjut">▶ Lanjutkan Proses</button>` : `<span style="font-size:12px;font-weight:700">Hanya PPIC / Master yang bisa melanjutkan.</span>`}
        </div>`;
    }

    openModal(`
      <div class="pp-md-head">
        <div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            <h2 class="modal-title" style="margin:0;color:#B50E1B">${PP.safeEsc(jo.flight_no || 'TANPA FLIGHT')}</h2>
            <span class="pp-p pp-${p}">${p}</span>
          </div>
          <div class="pp-tnum" style="font-size:12.5px;color:var(--bal-muted,#6E5D64);margin-top:2px">
            <strong>${PP.safeEsc(jo.job_order_no)}</strong> · ${PP.safeEsc(jo.customer_name || '-')}
          </div>
        </div>
        <button type="button" class="btn btn-sm" id="ppMdClose">Tutup</button>
      </div>

      <div class="pp-md-summary">
        <div><div class="pp-kpi-lbl">Total Qty SO/Prod</div><strong class="pp-tnum">${PP.safeNum(jo.qty_produksi)} pcs</strong></div>
        <div><div class="pp-kpi-lbl">Width Spec</div><strong class="pp-tnum">${PP.safeEsc(jo.size_spec || dur.specTeks)}</strong></div>
        <div><div class="pp-kpi-lbl">Est. Waktu Prod.</div><strong class="pp-tnum" style="color:#1D4ED8">${PP.safeEsc(dur.labelSingkat)}</strong></div>
        ${PP.pakaiTinta(jo) ? `<div><div class="pp-kpi-lbl">Tinta</div>${PP.tintaBadge(jo.tinta)}</div>` : ''}
        <div><div class="pp-kpi-lbl">Tanggal Tenggat</div><strong class="pp-tnum" style="color:${late?'#B50E1B':'inherit'}">${PP.safeDate(jo.delivery_date)}${late?' (Telat)':''}</strong></div>
      </div>

      <div style="font-size:11.5px;font-weight:700;color:var(--bal-muted,#6E5D64);margin-bottom:5px">Alur Proses (Spec):</div>
      <div class="pp-steps-bar">${stepsHtml}</div>

      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px;gap:6px;flex-wrap:wrap">
        <span style="font-size:11.5px;font-weight:700;color:var(--bal-muted,#6E5D64)">Rincian Item &amp; Qty SO (${items.length} baris)</span>
        <div style="display:flex;align-items:center;gap:6px">
          <select id="ppSelMesin" class="pp-select" style="height:28px;font-size:12px">
            ${allMachineOpts.map(opt => `<option value="${PP.safeEsc(opt)}" ${opt===curMachVal?'selected':''}>${PP.safeEsc(opt)}</option>`).join('')}
          </select>
          <button type="button" class="btn btn-sm" id="ppBtnPindahM" style="height:28px;font-size:11.5px">Simpan Mesin</button>
        </div>
      </div>

      <div class="pp-items-box">
        <table class="pp-tbl">
          <thead>
            <tr><th>#</th><th>Item Code</th><th>Nama Item</th><th>Width Spec</th><th style="text-align:right">Qty SO</th></tr>
          </thead>
          <tbody>${itemsRows}</tbody>
        </table>
      </div>

      <div class="pp-confirm-bar">
        ${confirmControlsHtml}
      </div>
    `, { drawer: true });

    const commitAction = (logType, logDetail, toastMsg, allowUndo = true) => {
      if (typeof addLog === 'function') addLog(logType, jo.job_order_no, logDetail);
      if (typeof saveState === 'function') saveState();
      closeModal();
      if (typeof render === 'function') render();
      else renderPapan(boardEl);
      if (typeof showToast === 'function') showToast(toastMsg, allowUndo);
    };

    document.getElementById('ppMdClose').onclick = closeModal;

    document.getElementById('ppBtnPindahM').onclick = () => {
      const val = document.getElementById('ppSelMesin').value;
      const oldM = curMachVal;
      const cek = PP.alasanTidakCocok(jo, ...pecahMesin(val));
      if (cek) { showToast(`Tidak bisa dipindah: ${cek}.`); return; }
      if (typeof captureUndo === 'function') captureUndo();
      PP.pindahMesin(jo, ...pecahMesin(val));
      commitAction('PINDAH MESIN', `${oldM} → ${val}`, `${jo.job_order_no} diarahkan ke ${val}`, true);
    };

    const btnMulai = document.getElementById('ppActMulai');
    if (btnMulai && curStep) {
      btnMulai.onclick = () => {
        const belumAda = curStep.divisi === 'Produksi' && (!jo.mesin || String(jo.mesin).startsWith('00'));
        const tujuan = pecahMesin(document.getElementById('ppSelMesin').value);
        const cek = belumAda ? PP.alasanTidakCocok(jo, ...tujuan) : '';
        if (cek) { showToast(`Tidak bisa dimulai: ${cek}.`); return; }
        if (!belumAda && !PP.mesinSiapDipakai(jo)) return;
        if (typeof captureUndo === 'function') captureUndo();
        if (belumAda) PP.pindahMesin(jo, ...tujuan);
        curStep.status = 'DIKERJAKAN';
        curStep.mulai_iso = new Date().toISOString();
        curStep.started_at = (typeof nowTime === 'function') ? nowTime() : new Date().toLocaleTimeString('id-ID');
        commitAction('MULAI TAHAP', `${curStep.label || curStep.divisi} dimulai via laptop`, `${jo.job_order_no} mulai dikerjakan`, true);
      };
    }

    const btnSelesai = document.getElementById('ppActSelesai');
    if (btnSelesai && curStep) {
      btnSelesai.onclick = () => {
        const baik = Math.max(0, Number(document.getElementById('ppInpBaik').value) || 0);
        const rej = Math.max(0, Number(document.getElementById('ppInpRej').value) || 0);
        PP.konfirmasiKualitas(jo, baik, rej, () => {
        if (curStep.status !== 'DIKERJAKAN') { showToast('Status JO sudah berubah dari perangkat lain. Cek lagi.'); return; }
        if (typeof captureUndo === 'function') captureUndo();
        curStep.status = 'SELESAI';
        curStep.qty_baik = baik;
        curStep.qty_reject = rej;
        curStep.finished_at = (typeof nowTime === 'function') ? nowTime() : new Date().toLocaleTimeString('id-ID');
        jo.qty_baik_akhir = baik;
        jo.qty_reject_akhir = (Number(jo.qty_reject_akhir) || 0) + rej;

        const nextIdx = PP.getCurStepIdx(jo);
        if (nextIdx === -1) {
          jo.gudang_diterima = true;
          jo.terkirim = true;
          commitAction('TERKIRIM', `Semua tahap selesai · Baik ${PP.safeNum(baik)}, Reject ${PP.safeNum(rej)}`, `${jo.job_order_no} selesai & terkirim!`, true);
        } else {
          const nxt = steps[nextIdx];
          const nxtNama = nxt.divisi === 'Gudang' ? 'Logistik / Packing' : (nxt.label || nxt.divisi);
          commitAction('SELESAI TAHAP', `${curStep.label || curStep.divisi} selesai → lanjut ke ${nxtNama}`, `${jo.job_order_no} lanjut ke ${nxtNama}`, true);
        }
        });
      };
    }

    const btnKirim = document.getElementById('ppActKirim');
    if (btnKirim && curStep) {
      btnKirim.onclick = () => PP.konfirmasiKualitas(jo, Number(jo.qty_baik_akhir) || Number(jo.qty_produksi) || 0, Number(jo.qty_reject_akhir) || 0, () => {
        if (typeof captureUndo === 'function') captureUndo();
        steps.forEach(s => { s.status = 'SELESAI'; });
        jo.gudang_diterima = true;
        jo.terkirim = true;
        commitAction('TERKIRIM', 'Konfirmasi kirim langsung dari Logistik/Packing', `${jo.job_order_no} ditandai Terkirim!`, true);
      });
    }

    const btnStop = document.getElementById('ppActStop');
    if (btnStop && curStep) btnStop.onclick = () => PP.laporKendalaJo(jo, curStep);
    const btnStopMesin = document.getElementById('ppActStopMesin');
    if (btnStopMesin) btnStopMesin.onclick = () => PP.laporKendalaMesin(PP.idMesinSaatIni(jo));

    const btnLanjut = document.getElementById('ppActLanjut');
    if (btnLanjut && curStep) {
      btnLanjut.onclick = () => {
        if (!PP.mesinSiapDipakai(jo)) return;
        if (typeof captureUndo === 'function') captureUndo();
        PP.lanjutkanStep(curStep);
        commitAction('LANJUT PROSES', `${curStep.label || curStep.divisi} dilanjutkan`, `${jo.job_order_no} dilanjutkan kembali`, true);
      };
    }
  };
})();