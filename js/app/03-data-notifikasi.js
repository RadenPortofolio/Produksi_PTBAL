'use strict';

// ============================================================
// 3. DATA CONTOH REALISTIS (SESUAI PDF ASLI & EKSPOR ECOUNT)
// ============================================================
function makeEmptyState() {
  return {
    role: 'ppic',
    page: 'dashboard',
    userProfile: null,
    antreanTab: 'jadwal',
    historiTab: 'lacak',
    hpEasyMode: false,
    inputPdfBusy: false,
    inputPdfPct: 0,
    inputPdfStatus: '',
    inputPdfInfo: '',
    priorityDays: 7,
    boardView: 'kanban',
    boardFilter: 'semua',
    boardQuery: '',
    siapTab: 'BELUM_DICEK',
    siapArea: 'Semua',
    siapQuery: '',
    antreanMachine: 'Flexo 1',
    antreanSelected: {},
    machines: JSON.parse(JSON.stringify(MACHINES)),
    hpOperatorId: 'op-flexo1',
    hpUnlocked: true,
    hpSubTab: 'mudah',
    hpActiveJo: '',
    hpSearchQuery: '',
    hpRejected: null,
    hpCamActive: false,
    lacakTab: 'lacak',
    lacakQuery: '',
    importPreview: null,
    lastScans: {},
    notifications: [],
    notifUnread: 0,
    jos: [],
    logs: []
  };
}
const makeSampleState = makeEmptyState;

function statusBadgeHtml(status, prefix = '') {
  const st = String(status || 'MENUNGGU').toUpperCase();
  if (st === 'SELESAI') return `<span class="badge b-ok">✓ ${esc(prefix)}SELESAI</span>`;
  if (st === 'BERHENTI') return `<span class="badge b-err">⛔ ${esc(prefix)}BERHENTI</span>`;
  if (st === 'DIKERJAKAN') return `<span class="badge b-work">⚙ ${esc(prefix)}DIKERJAKAN</span>`;
  return `<span class="badge b-neu">⏳ ${esc(prefix)}${esc(st)}</span>`;
}

function confirmProdAction({ title, jo, detail, actionLabel = 'Ya, Kirim Sekarang', actionClass = 'btn-primary', onConfirm }) {
  openModal(`
    <h2 class="modal-title" style="margin-bottom:6px">${esc(title)}</h2>
    ${jo ? `
      <div class="confirm-box">
        <div style="font-weight:800;font-size:15px" class="tnum">${esc(jo.flight_no || '-')} · ${esc(jo.job_order_no || '-')}</div>
        <div style="font-size:13px;margin-top:3px">${esc(jo.customer_name || '-')} — <strong>${fmtNum(jo.qty_produksi || 0)} pcs</strong></div>
        <div class="jo-meta" style="margin-top:2px">${esc(jo.item_name || '')}</div>
      </div>
    ` : ''}
    ${detail ? `<div style="font-size:13.5px;margin-bottom:14px;line-height:1.5">${detail}</div>` : ''}
    <div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap">
      <button class="btn" id="btnConfCancel" style="min-height:44px;flex:1">Cek Lagi</button>
      <button class="btn ${actionClass}" id="btnConfOk" style="min-height:44px;flex:1">${esc(actionLabel)}</button>
    </div>
  `);
  document.getElementById('btnConfCancel').onclick = closeModal;
  document.getElementById('btnConfOk').onclick = () => {
    closeModal();
    if (typeof onConfirm === 'function') onConfirm();
  };
}

function pushNotification(title, body, level = 'info', joNo = '') {
  if (!Array.isArray(state.notifications)) state.notifications = [];
  state.notifications.unshift({
    id: Date.now() + '-' + Math.random().toString(36).slice(2, 6),
    ts: nowTime(),
    title: String(title || 'Pembaruan Realtime'),
    body: String(body || ''),
    level,
    joNo: joNo || '',
    read: false
  });
  if (state.notifications.length > 60) state.notifications.length = 60;
  state.notifUnread = state.notifications.filter(n => !n.read).length;
  updateNotifBadgeUI();
}

function updateNotifBadgeUI() {
  const cnt = Number(state.notifUnread) || 0;
  document.querySelectorAll('#notifBadge, .js-notif-badge').forEach(el => {
    el.textContent = cnt > 99 ? '99+' : String(cnt);
    el.style.display = cnt > 0 ? 'inline-flex' : 'none';
  });
}

function openNotifModal() {
  const list = Array.isArray(state.notifications) ? state.notifications : [];
  state.notifications.forEach(n => { n.read = true; });
  state.notifUnread = 0;
  updateNotifBadgeUI();
  openModal(`
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
      <h2 class="modal-title" style="margin:0">Notifikasi Realtime</h2>
      <button class="btn btn-sm" id="btnCloseNotif">Tutup</button>
    </div>
    ${list.length === 0
      ? `<div class="empty-box">Belum ada notifikasi realtime di sesi ini. Pembaruan dari perangkat lain akan muncul otomatis di sini.</div>`
      : `<div style="display:flex;flex-direction:column;gap:8px;max-height:58vh;overflow-y:auto">
          ${list.map(n => `
            <div style="padding:10px 12px;border-radius:10px;border:1px solid var(--border);background:var(--surface-2)">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
                <strong style="font-size:13px">${esc(n.title)}</strong>
                <span class="jo-meta tnum">${esc(n.ts)}</span>
              </div>
              <div style="font-size:12.5px;margin-top:3px;color:var(--text-muted)">${esc(n.body)}</div>
              ${n.joNo && state.jos.some(j => j.job_order_no === n.joNo) ? `<button class="btn btn-sm" style="margin-top:6px" data-notif-jo="${esc(n.joNo)}">Lihat JO ${esc(n.joNo)}</button>` : ''}
            </div>
          `).join('')}
        </div>
        <div style="margin-top:10px;display:flex;justify-content:flex-end">
          <button class="btn btn-sm" id="btnClearNotif">Bersihkan Daftar</button>
        </div>`
    }
  `);
  document.getElementById('btnCloseNotif').onclick = closeModal;
  const bClr = document.getElementById('btnClearNotif');
  if (bClr) bClr.onclick = () => { state.notifications = []; state.notifUnread = 0; closeModal(); updateNotifBadgeUI(); };
  document.querySelectorAll('[data-notif-jo]').forEach(b => b.onclick = () => {
    const joNo = b.dataset.notifJo;
    closeModal();
    showJoDetailModal(joNo);
  });
}
