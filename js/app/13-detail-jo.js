'use strict';

function showJoDetailModal(joNo) {
  const j = state.jos.find(x => x.job_order_no === joNo);
  if (!j) return;
  const pr = calcPriority(j, state.priorityDays);
  const canEdit = ['master', 'ppic'].includes(state.role);
  openModal(`
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px">
      <div>
        <div class="badge b-${pr.toLowerCase()}">${pr}</div>
        <h2 class="modal-title" style="margin-top:6px">${esc(j.flight_no)} · ${esc(j.job_order_no)}</h2>
        <div class="jo-meta">${esc(j.customer_name)} · PO: ${esc(j.po_customer)}</div>
      </div>
      <button class="btn btn-sm" id="mClose">Tutup</button>
    </div>
    <div style="margin:12px 0;padding:12px;background:var(--surface-2);border-radius:10px;font-size:13px">
      <div><strong>Barang:</strong> ${esc(j.item_name)} (${esc(j.item_code)})</div>
      <div><strong>Qty Produksi:</strong> <span class="tnum">${fmtNum(j.qty_produksi)} pcs</span> (SO: ${fmtNum(j.qty_so)} · BOM: ${fmtNum(j.qty_bom)})</div>
      <div><strong>Tanggal Kirim:</strong> <span class="tnum">${fmtDate(j.delivery_date)}</span> · <strong>Mesin:</strong> ${esc(j.mesin)}</div>
      <div><strong>Status ECOUNT:</strong> ${esc(j.progress_ecount)} · <strong>Kesiapan Produksi:</strong> ${esc(j.readiness)} ${j.hold_reason ? `(${esc(j.hold_reason)})` : ''}</div>
    </div>
    <strong style="font-size:13px">Alur Proses (Otomatis dari Rute <code>&gt;&gt;</code>):</strong>
    <div class="step-line">
      ${j.steps.map((s, idx) => `
        <div class="step-item">
          ${statusBadgeHtml(s.status, (idx+1) + '. ')}
          <div style="font-size:13px">
            <strong>${esc(s.label)}</strong> <span class="jo-meta">(${esc(s.detail)})</span>
            ${s.stopReason ? `<div style="color:var(--err-text);font-size:12px">Alasan berhenti: ${esc(s.stopReason)}</div>` : ''}
            ${s.selesaiJam ? `<div class="jo-meta">Selesai ${esc(s.selesaiJam)} · Baik ${fmtNum(s.qtyBaik)} · Rusak ${fmtNum(s.qtyReject)}</div>` : ''}
          </div>
        </div>
      `).join('')}
    </div>
    ${(canEdit && !j.terkirim) || state.role === 'master' ? `
      <div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--border);display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end">
        ${state.role === 'master' ? `<button class="btn btn-sm btn-err" id="mDeleteJo" style="margin-right:auto">Hapus JO Permanen</button>` : ''}
        ${canEdit && !j.terkirim ? `<button class="btn btn-sm" id="mToggleUrgent">${j.penting ? 'Cabut Tanda Penting' : 'Tandai Penting (Urgent)'}</button>` : ''}
        ${canEdit && !j.terkirim && getAllowedMenus().includes('hp') ? `<button class="btn btn-sm btn-primary" id="mOpenInHp">Buka di Mode HP</button>` : ''}
      </div>
    ` : ''}
  `, { drawer: true });
  document.getElementById('mClose').onclick = closeModal;
  const bUrg = document.getElementById('mToggleUrgent');
  if (bUrg) bUrg.onclick = () => {
    j.penting = !j.penting;
    j.manualPriority = '';
    addLog('UBAH PRIORITAS', j.job_order_no, j.penting ? 'Ditandai Penting/Urgent' : 'Tanda Penting dicabut');
    saveState(); closeModal(); render(); showToast(`Prioritas ${j.job_order_no} diperbarui.`);
  };
  const bHp = document.getElementById('mOpenInHp');
  if (bHp) bHp.onclick = () => {
    state.hpActiveJo = j.job_order_no;
    state.hpSubTab = 'mudah';
    closeModal();
    setPage('hp');
  };
  const bDel = document.getElementById('mDeleteJo');
  if (bDel) bDel.onclick = () => {
    if (state.role !== 'master') { showToast('Hanya Master Account yang boleh menghapus JO.'); return; }
    confirmProdAction({
      title: 'Hapus JO Permanen?',
      jo: j,
      detail: 'Tindakan ini akan menghapus JO dari daftar aktif dan database Supabase (jika online). Audit log tetap tersimpan permanen.',
      actionLabel: 'Ya, Hapus Permanen',
      actionClass: 'btn-err',
      onConfirm: async () => {
        const cloud = window.PTBAL_CLOUD;
        if (cloud && cloud.isOnline() && !(await cloud.deleteJob(j.job_order_no))) return;
        state.jos = state.jos.filter(x => x.job_order_no !== j.job_order_no);
        if (state.hpActiveJo === j.job_order_no) state.hpActiveJo = '';
        addLog('HAPUS JO', j.job_order_no, `JO ${j.flight_no} (${j.customer_name}) dihapus permanen oleh Master.`);
        saveState();
        render();
        showToast(`JO ${j.job_order_no} berhasil dihapus.`);
      }
    });
  };
}
