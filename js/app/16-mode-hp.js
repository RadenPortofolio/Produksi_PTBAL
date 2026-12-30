'use strict';

// ============================================================
// 9. LAYAR 5: HP LANTAI PABRIK (MODE MUDAH + CARI 3-IN-1 + ANTI-LONCAT)
// ============================================================

function getOperator() {
  const roleObj = ROLES.find(r => r.id === state.role) || ROLES[0];
  const prof = state.userProfile;
  const roleDefaultDiv = {
    produksi: 'Produksi', finishing: 'Finishing', qc: 'QC', gudang: 'Gudang',
    master: 'Produksi', ppic: 'Produksi'
  }[state.role] || roleObj.divisi;
  const roleDefaultMesin = {
    Produksi: 'Area Produksi', Finishing: 'Centre Fold / Finishing',
    QC: 'Meja QC', Gudang: 'Gudang Kirim'
  };
  const div = (prof && prof.divisi && ['Produksi','Finishing','QC','Gudang'].includes(prof.divisi))
    ? prof.divisi
    : roleDefaultDiv;
  return {
    id: (prof && prof.id) || ('role-' + state.role),
    nama: (prof && prof.full_name) || roleObj.label,
    divisi: div,
    mesin: (prof && prof.mesin) || roleDefaultMesin[div] || 'Lantai Pabrik',
    leader: ['master', 'ppic', 'produksi'].includes(state.role)
  };
}

function tryOpenJoInHp(joNo) {
  const op = getOperator();
  const j = state.jos.find(x => x.job_order_no === joNo);
  if (!j) return;

  // Cek kesiapan material sebelum tahap Produksi dimulai
  if (op.divisi === 'Produksi' && j.readiness !== 'SIAP') {
    addLog('SCAN DITOLAK', j.job_order_no, `Ditolak di ${op.divisi}: Material belum berstatus SIAP (${j.readiness}).`, op.divisi);
    state.hpRejected = {
      jo: j,
      title: 'Material belum siap',
      desc: `${j.job_order_no} masih berstatus "${j.readiness === 'TAHAN' ? 'Tahan: ' + j.hold_reason : 'Belum Dicek'}" di gerbang Kesiapan Material.`,
      prevLabel: 'Kesiapan Material (Tim Produksi)',
      curLabel: `${op.divisi} (${op.mesin})`
    };
    saveState(); render(); return;
  }

  // Aturan Keras Anti-Loncat (HpTolak)
  const myIdx = j.steps.findIndex(s => s.divisi === op.divisi);
  if (myIdx === -1) {
    addLog('SCAN DITOLAK', j.job_order_no, `JO ini tidak melewati divisi ${op.divisi}.`, op.divisi);
    state.hpRejected = {
      jo: j, title: 'Bukan rute divisimu',
      desc: `${j.job_order_no} tidak memiliki tahapan ${op.divisi} pada rutenya.`,
      prevLabel: 'Rute JO', curLabel: op.divisi
    };
    saveState(); render(); return;
  }

  const prevIncomplete = j.steps.slice(0, myIdx).find(s => s.status !== 'SELESAI');
  if (prevIncomplete) {
    addLog('SCAN DITOLAK', j.job_order_no, `Anti-loncat di ${op.divisi}: tahap sebelumnya (${prevIncomplete.label}) belum Selesai.`, op.divisi);
    state.hpRejected = {
      jo: j,
      title: 'Belum bisa diproses',
      desc: `${j.job_order_no} belum di-scan Selesai di ${prevIncomplete.label}. Barang tidak boleh pindah sebelum proses sebelumnya ditutup.`,
      prevLabel: prevIncomplete.label,
      curLabel: `${op.divisi} (${op.mesin})`
    };
    saveState(); render(); return;
  }

  state.hpRejected = null;
  state.hpActiveJo = j.job_order_no;
  state.hpSubTab = 'mudah';
  stopCamera();
  saveState(); render();
}

function renderHp(el) {
  const op = getOperator();

  // v7: Login langsung memakai akun Supabase (tanpa PIN dummy 4 digit)

  // Layar Tolak Anti-Loncat (HpTolak)
  if (state.hpRejected) {
    const rej = state.hpRejected;
    el.innerHTML = `<div class="hp-stage ${state.hpEasyMode ? 'easy-mode' : ''}"><div class="hp-frame">
      <div class="hp-hdr" style="background:linear-gradient(160deg,#991B1B,#6B0F1A)">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <img src="${LOGO_URI}" alt="PT BAL">
          <span class="badge" style="background:rgba(255,255,255,.2);color:#fff">${esc(op.divisi)}</span>
        </div>
        <h2 style="margin:10px 0 2px;font-size:22px;font-weight:800">${esc(rej.title)}</h2>
        <div style="font-size:13px;color:#FECACA">${esc(op.mesin)}</div>
      </div>
      <div class="hp-body">
        <div class="hp-card" style="border-color:#EF4444">
          <div style="font-size:16px;font-weight:800;color:var(--err-text);margin-bottom:6px">${esc(rej.jo.flight_no)} · ${esc(rej.jo.job_order_no)}</div>
          <p style="margin:0 0 12px;font-size:14px">${esc(rej.desc)}</p>
          <div class="step-line">
            <div class="step-item"><span class="badge b-err">Belum Selesai</span><div><strong>${esc(rej.prevLabel)}</strong></div></div>
            <div class="step-item"><span class="badge b-neu">Terkunci</span><div><strong>${esc(rej.curLabel)}</strong></div></div>
          </div>
          <div class="jo-meta" style="margin-top:10px">Percobaan scan ini otomatis dicatat ke Audit Log.</div>
        </div>
        <button class="btn btn-lg btn-primary" id="btnRejBack">Scan / Pilih JO Lain</button>
      </div>
    </div></div>`;
    document.getElementById('btnRejBack').onclick = () => { state.hpRejected = null; state.hpSubTab = 'cari'; render(); };
    return;
  }

  // Daftar antrean untuk divisi operator aktif
  const divQueue = state.jos.filter(j => {
    if (j.terkirim) return false;
    const myIdx = j.steps.findIndex(s => s.divisi === op.divisi);
    if (myIdx === -1) return false;
    if (j.steps[myIdx].status === 'SELESAI') return false;
    if (op.divisi === 'Produksi') return j.readiness === 'SIAP';
    return j.steps.slice(0, myIdx).every(s => s.status === 'SELESAI');
  });

  // Pastikan hpActiveJo valid untuk divisi saat ini (atau ambil teratas)
  let curJo = divQueue.find(j => j.job_order_no === state.hpActiveJo) || divQueue[0] || null;
  if (curJo) state.hpActiveJo = curJo.job_order_no;

  let bodyHtml = '';
  if (state.hpSubTab === 'mudah') {
    if (!curJo) {
      bodyHtml = `<div class="hp-card" style="text-align:center;padding:28px 16px">
        <strong style="font-size:16px">Tidak ada antrean aktif di ${esc(op.divisi)}</strong>
        <p class="jo-meta">Semua JO yang siap untuk divisimu sudah selesai, atau masih menunggu tahap sebelumnya.</p>
        <button class="btn btn-lg btn-primary" id="btnGoCariEmpty" style="width:100%">Cari / Scan Kertas JO</button>
      </div>`;
    } else {
      const pr = calcPriority(curJo, state.priorityDays);
      const stepIdx = curJo.steps.findIndex(s => s.divisi === op.divisi);
      const step = curJo.steps[stepIdx];
      const isGudang = op.divisi === 'Gudang';

      bodyHtml = `
        <div class="hp-card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
            <span class="badge b-${pr.toLowerCase()}">${pr}</span>
            <span class="badge b-neu tnum">Kirim ${fmtDate(curJo.delivery_date)}</span>
          </div>
          <div style="font-size:22px;font-weight:800;margin-top:6px" class="tnum">${esc(curJo.flight_no)}</div>
          <div class="jo-meta tnum" style="font-weight:700">${esc(curJo.job_order_no)} (Ekor -${getShortTail(curJo.job_order_no)})</div>
          <div style="font-size:14px;font-weight:700;margin-top:6px">${esc(curJo.customer_name)}</div>
          <div class="jo-meta">${esc(curJo.item_name)}</div>
          <div style="margin-top:8px;display:flex;justify-content:space-between;align-items:center;padding:8px 10px;background:var(--surface-2);border-radius:10px">
            <span style="font-size:12px;color:var(--text-muted)">Target Qty</span>
            <strong class="tnum" style="font-size:16px">${fmtNum(curJo.qty_produksi)} pcs</strong>
          </div>
          <div class="route-pills" style="margin-top:10px">
            ${curJo.steps.map((s, i) => `<span class="r-pill ${s.status==='SELESAI'?'done':(i===stepIdx?'now':'lock')}">${esc(s.divisi)}</span>`).join('')}
          </div>
        </div>

        ${isGudang ? `
          ${!curJo.gudang_diterima ? `
            <button class="btn btn-xl btn-primary" id="btnGdgTerima">TERIMA BARANG DI GUDANG</button>
          ` : `
            <div class="badge b-ok" style="justify-content:center;padding:8px">Barang sudah di Gudang · Siap Kirim</div>
            <button class="btn btn-xl btn-ok" id="btnGdgKirim">KIRIM KE CUSTOMER (SELESAI)</button>
          `}
        ` : (
          step.status === 'MENUNGGU' ? `
            <button class="btn btn-xl btn-primary" id="btnHpMulai">MULAI KERJA</button>
            <button class="btn btn-lg" id="btnHpGantiCari">Scan / Cari Kertas JO Lain</button>
          ` : (step.status === 'DIKERJAKAN' ? `
            <div class="badge b-work" style="justify-content:center;padding:8px">⚙ DIKERJAKAN sejak ${esc(step.mulaiJam || 'tadi')}</div>
            <button class="btn btn-xl btn-ok" id="btnHpSelesai">SELESAI / SERAH</button>
            <button class="btn btn-lg btn-warn" id="btnHpStop">ADA MASALAH (BERHENTI)</button>
          ` : `
            <div class="badge b-err" style="justify-content:center;padding:10px">BERHENTI: ${esc(step.stopReason)}</div>
            <button class="btn btn-xl btn-primary" id="btnHpResume">LANJUT KERJA</button>
          `)
        )}
      `;
    }
  } else if (state.hpSubTab === 'cari') {
    const q = state.hpSearchQuery.trim().toLowerCase();
    // Cari di semua JO aktif (agar bisa menguji Anti-Loncat HpTolak juga!)
    const matches = q ? state.jos.filter(j => !j.terkirim && (
      j.flight_no.toLowerCase().includes(q) ||
      j.job_order_no.toLowerCase().includes(q) ||
      j.customer_name.toLowerCase().includes(q)
    )) : divQueue;

    // Utamakan yang sesuai divisi operator dulu saat hasil banyak
    const divMatches = matches.filter(j => {
      const idx = j.steps.findIndex(s => s.divisi === op.divisi);
      return idx !== -1 && j.steps[idx].status !== 'SELESAI';
    });
    const shown = divMatches.length ? divMatches : matches;

    bodyHtml = `
      <div class="hp-card">
        <strong style="font-size:15px">Scan Foto Kertas JO / Cari Kode</strong>
        <div class="jo-meta" style="margin-bottom:10px">Ketik 4 digit Flight atau 3 digit ekor JO, atau tekan tombol foto untuk scan kertas JO.</div>
        <button class="btn btn-lg btn-primary" id="btnHpScanJo" style="width:100%;margin-bottom:8px">📷 Scan Foto Kertas JO</button>
        <div style="display:flex;gap:6px">
          <input class="input" id="hpSearchInp" placeholder="Ketik No. Flight, No. JO, atau Customer..." value="${esc(state.hpSearchQuery)}" style="flex:1;min-height:44px;font-weight:700">
          ${state.hpSearchQuery ? `<button class="btn" id="btnHpClearQ" style="min-height:44px">Reset</button>` : ''}
        </div>
      </div>

      <div style="display:flex;justify-content:space-between;align-items:center;padding:0 2px">
        <strong style="font-size:13px">${q ? `Hasil Pencarian (${shown.length} JO)` : `Daftar JO Siap di ${esc(op.divisi)} (${shown.length})`}</strong>
        <span class="jo-meta">Ketuk kartu untuk proses</span>
      </div>

      ${q && shown.length > 1 ? `<div class="badge b-info" style="padding:8px 10px;white-space:normal">Ada ${shown.length} JO cocok — pilih kartu sesuai ekor JO &amp; Qty pada kertas:</div>` : ''}

      <div style="display:flex;flex-direction:column;gap:8px">
        ${shown.length === 0 ? `<div class="empty-box">${q ? `Tidak ditemukan JO dengan kode "${esc(state.hpSearchQuery)}".` : `Belum ada JO aktif di antrean ${esc(op.divisi)}.`}</div>` :
          shown.map(j => {
            const pr = calcPriority(j, state.priorityDays);
            const mySt = j.steps.find(s => s.divisi === op.divisi);
            const stVal = mySt ? mySt.status : 'MENUNGGU';
            return `<div class="hp-card" style="cursor:pointer" data-pick-hp="${esc(j.job_order_no)}">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
                <strong class="tnum" style="font-size:16px">${esc(j.flight_no)} · <span style="color:var(--accent)">-${getShortTail(j.job_order_no)}</span></strong>
                <div style="display:flex;gap:5px;align-items:center">
                  ${statusBadgeHtml(stVal)}
                  <span class="badge b-${pr.toLowerCase()}">${pr}</span>
                </div>
              </div>
              <div style="font-size:13px;font-weight:700;margin-top:4px">${esc(j.customer_name)} · <span class="tnum">${fmtNum(j.qty_produksi)} pcs</span></div>
              <div class="jo-meta">${esc(j.item_name)}</div>
              <div style="margin-top:8px;display:flex;justify-content:space-between;align-items:center">
                <span class="badge b-neu">${esc(j.mesin)} · Kirim ${fmtDate(j.delivery_date)}</span>
                <span style="font-size:12px;font-weight:800;color:var(--accent)">Buka →</span>
              </div>
            </div>`;
          }).join('')
        }
      </div>
    `;
  } else if (state.hpSubTab === 'riwayat') {
    const myLogs = state.logs.filter(l => l.divisi === op.divisi).slice(0, 15);
    bodyHtml = `
      <div class="hp-card">
        <strong>Riwayat ${esc(op.divisi)}</strong>
        <div class="jo-meta" style="margin-bottom:10px">15 aktivitas terakhir di divisimu (permanen).</div>
        ${myLogs.length === 0 ? '<div class="jo-meta">Belum ada riwayat di divisi ini.</div>' :
          myLogs.map(l => `<div style="padding:8px 0;border-bottom:1px solid var(--border);font-size:13px">
            <div style="display:flex;justify-content:space-between"><strong>${esc(l.aksi)}</strong><span class="jo-meta tnum">${esc(l.ts)}</span></div>
            <div class="tnum" style="font-weight:700">${esc(l.jo)}</div>
            <div class="jo-meta">${esc(l.detail)}</div>
          </div>`).join('')
        }
      </div>
    `;
  }

  el.innerHTML = `<div class="hp-stage ${state.hpEasyMode ? 'easy-mode' : ''}"><div class="hp-frame">
    <div class="hp-hdr">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
        <img src="${LOGO_URI}" alt="PT BAL">
        <div style="display:flex;gap:6px;align-items:center">
          <button class="m-bell" id="btnHpNotif" title="Notifikasi">
            <span>🔔</span><span class="notif-dot js-notif-badge" style="display:${state.notifUnread > 0 ? 'inline-flex' : 'none'}">${state.notifUnread > 99 ? '99+' : (state.notifUnread || 0)}</span>
          </button>
          <button id="btnHpEasy" style="background:rgba(255,255,255,.22);color:#fff;border:1px solid rgba(255,255,255,.35);border-radius:8px;padding:5px 8px;font-size:11px;font-weight:700">${state.hpEasyMode ? 'Normal' : 'Teks Besar'}</button>
        </div>
      </div>
      <h2 style="margin:8px 0 2px;font-size:20px;font-weight:800">${esc(op.divisi)} · ${esc(op.mesin)}</h2>
      <div style="font-size:12px;color:#FBDDE0">${esc(op.nama)} · ${divQueue.length} JO aktif di divisimu</div>
    </div>

    <div class="hp-body">${bodyHtml}</div>

    <div class="hp-nav">
      <button class="hp-nav-btn ${state.hpSubTab==='mudah'?'active':''}" data-hptab="mudah">${svgIcon('M13 10V3L4 14h7v7l9-11h-7z',18)}Mode Mudah</button>
      <button class="hp-nav-btn ${state.hpSubTab==='cari'?'active':''}" data-hptab="cari">${svgIcon('M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M4 12h16',18)}Cari / Scan</button>
      ${op.divisi === 'Produksi' ? `<button class="hp-nav-btn" id="btnHpGoSiap">${svgIcon('M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z',18)}Kesiapan</button>` : ''}
      <button class="hp-nav-btn ${state.hpSubTab==='riwayat'?'active':''}" data-hptab="riwayat">${svgIcon('M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z',18)}Riwayat</button>
    </div>
  </div></div>`;

  const btnHpN = document.getElementById('btnHpNotif');
  if (btnHpN) btnHpN.onclick = openNotifModal;
  const btnEasy = document.getElementById('btnHpEasy');
  if (btnEasy) btnEasy.onclick = () => { state.hpEasyMode = !state.hpEasyMode; saveState(); render(); };
  el.querySelectorAll('[data-hptab]').forEach(b => b.onclick = () => { stopCamera(); state.hpSubTab = b.dataset.hptab; render(); });
  const goSiap = document.getElementById('btnHpGoSiap');
  if (goSiap) goSiap.onclick = () => setPage('siap');

  // Event handler Mode Mudah
  const bEmpty = document.getElementById('btnGoCariEmpty');
  if (bEmpty) bEmpty.onclick = () => { state.hpSubTab = 'cari'; render(); };
  const bGanti = document.getElementById('btnHpGantiCari');
  if (bGanti) bGanti.onclick = () => { state.hpSubTab = 'cari'; render(); };

  if (curJo && state.hpSubTab === 'mudah') {
    const stepIdx = curJo.steps.findIndex(s => s.divisi === op.divisi);
    const step = curJo.steps[stepIdx];

    const checkAntiDobel = (actionKey) => {
      const key = `${curJo.job_order_no}|${op.divisi}|${actionKey}`;
      const prev = state.lastScans[key] || 0;
      if (Date.now() - prev < 60000) {
        showToast('Anti-dobel aktif: aksi yang sama baru saja direkam (< 60 detik).');
        return false;
      }
      state.lastScans[key] = Date.now();
      return true;
    };

    const bMulai = document.getElementById('btnHpMulai');
    if (bMulai) bMulai.onclick = () => {
      confirmProdAction({
        title: 'Mulai Kerjakan JO Ini?',
        jo: curJo,
        detail: `Status tahap <strong>${esc(step.label)}</strong> akan berubah menjadi <strong>⚙ DIKERJAKAN</strong>.`,
        actionLabel: 'Ya, Kirim Sekarang',
        actionClass: 'btn-ok',
        onConfirm: () => {
          if (!checkAntiDobel('MULAI')) return;
          captureUndo();
          step.status = 'DIKERJAKAN';
          step.mulaiJam = nowTime();
          addLog('MULAI', curJo.job_order_no, `Mulai ${step.label} di ${op.mesin}.`, op.divisi);
          saveState(); render(); showToast(`${curJo.flight_no} (-${getShortTail(curJo.job_order_no)}) mulai dikerjakan.`, true);
        }
      });
    };

    const bStop = document.getElementById('btnHpStop');
    if (bStop) bStop.onclick = () => {
      openModal(`
        <h2 class="modal-title">Ada Masalah — ${esc(curJo.flight_no)}</h2>
        <div class="jo-meta" style="margin-bottom:10px">Pilih kendala agar atasan &amp; PPIC langsung tahu.</div>
        <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:12px">
          ${STOP_REASONS.map((r,i) => `<label style="display:flex;gap:8px;align-items:center;padding:10px;border:1px solid var(--border);border-radius:10px;cursor:pointer">
            <input type="radio" name="sreason" value="${esc(r)}" ${i===0?'checked':''}> <strong>${esc(r)}</strong>
          </label>`).join('')}
        </div>
        <div style="display:flex;justify-content:flex-end;gap:8px">
          <button class="btn" id="mCancelSt">Batal</button>
          <button class="btn btn-primary" id="mSaveSt">Berhenti &amp; Lapor</button>
        </div>
      `);
      document.getElementById('mCancelSt').onclick = closeModal;
      document.getElementById('mSaveSt').onclick = () => {
        const rs = document.querySelector('input[name="sreason"]:checked')?.value || STOP_REASONS[0];
        captureUndo();
        step.status = 'BERHENTI';
        step.stopReason = rs;
        // Jika bahan habis di tengah proses, tandai tahan ke PPIC
        if (rs.toLowerCase().includes('bahan habis')) {
          curJo.hold_reason = rs;
        }
        addLog('BERHENTI', curJo.job_order_no, `${step.label} berhenti: ${rs}`, op.divisi);
        saveState(); closeModal(); render();
        showToast('Status Berhenti tersimpan & dilaporkan ke PPIC.', true);
      };
    };

    const bResume = document.getElementById('btnHpResume');
    if (bResume) bResume.onclick = () => {
      confirmProdAction({
        title: 'Lanjutkan Pekerjaan JO?',
        jo: curJo,
        detail: `Status kendala akan ditutup dan tahap <strong>${esc(step.label)}</strong> kembali <strong>⚙ DIKERJAKAN</strong>.`,
        actionLabel: 'Ya, Kirim Sekarang',
        actionClass: 'btn-ok',
        onConfirm: () => {
          captureUndo();
          step.status = 'DIKERJAKAN';
          step.stopReason = '';
          addLog('LANJUT KERJA', curJo.job_order_no, `Melanjutkan ${step.label} di ${op.mesin}.`, op.divisi);
          saveState(); render(); showToast('Pekerjaan dilanjutkan.', true);
        }
      });
    };

    const bSelesai = document.getElementById('btnHpSelesai');
    if (bSelesai) bSelesai.onclick = () => {
      const maxAllowed = Math.ceil(curJo.qty_produksi * 1.05);
      openModal(`
        <h2 class="modal-title">Selesaikan ${esc(curJo.flight_no)} (-${getShortTail(curJo.job_order_no)})?</h2>
        <div class="jo-meta" style="margin-bottom:12px">Target: <strong class="tnum">${fmtNum(curJo.qty_produksi)} pcs</strong> · Toleransi maks (+5%): <strong class="tnum">${fmtNum(maxAllowed)} pcs</strong></div>
        <button class="btn btn-xl btn-ok" id="mAllGood" style="width:100%;margin-bottom:12px">YA, SEMUA BAGUS (${fmtNum(curJo.qty_produksi)} pcs)</button>
        <div style="padding:12px;background:var(--surface-2);border-radius:12px">
          <strong style="font-size:13px">Atau ada yang rusak / qty beda:</strong>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px">
            <div>
              <label style="font-size:12px;color:var(--text-muted)">Qty Bagus</label>
              <input type="number" class="input tnum" id="inpQtyBaik" value="${curJo.qty_produksi}" min="0" style="width:100%">
            </div>
            <div>
              <label style="font-size:12px;color:var(--text-muted)">Qty Rusak (Reject)</label>
              <input type="number" class="input tnum" id="inpQtyRej" value="0" min="0" style="width:100%">
            </div>
          </div>
          <div id="qtyErrMsg" style="color:var(--err-text);font-size:12px;font-weight:700;margin-top:6px"></div>
          <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:10px">
            <button class="btn" id="mCancelFin">Batal</button>
            <button class="btn btn-primary" id="mSaveCustomQty">Simpan Hasil</button>
          </div>
        </div>
      `);
      const finishStep = (baik, rej) => {
        if (baik + rej > maxAllowed) {
          document.getElementById('qtyErrMsg').textContent = `Ditolak: Total ${fmtNum(baik+rej)} melebihi batas toleransi +5% (${fmtNum(maxAllowed)} pcs).`;
          return;
        }
        if (!checkAntiDobel('SELESAI')) return;
        captureUndo();
        step.status = 'SELESAI';
        step.qtyBaik = baik;
        step.qtyReject = rej;
        step.selesaiJam = nowTime();
        step.oleh = op.nama;
        curJo.qty_reject_akhir = curJo.steps.reduce((acc, st) => acc + (Number(st.qtyReject) || 0), 0);
        curJo.qty_baik_akhir = baik;
        const nextSt = curJo.steps[stepIdx + 1];
        addLog('SELESAI', curJo.job_order_no, `${step.label} selesai (Baik ${fmtNum(baik)}, Reject ${fmtNum(rej)}) → lanjut ke ${nextSt ? nextSt.label : 'Gudang'}.`, op.divisi);
        saveState(); closeModal(); render();
        showToast(`${curJo.flight_no} diteruskan ke ${nextSt ? nextSt.label : 'Gudang'}.`, true);
      };
      const confirmFinish = (b, r) => {
        if (b + r > maxAllowed) {
          document.getElementById('qtyErrMsg').textContent = `Ditolak: Total ${fmtNum(b+r)} melebihi batas toleransi +5% (${fmtNum(maxAllowed)} pcs).`;
          return;
        }
        const nextSt = curJo.steps[stepIdx + 1];
        confirmProdAction({
          title: 'Konfirmasi Serah / Selesai',
          jo: curJo,
          detail: `Qty Bagus: <strong class="tnum">${fmtNum(b)} pcs</strong> · Qty Rusak: <strong class="tnum">${fmtNum(r)} pcs</strong>.<br>JO akan diteruskan ke tahap <strong>${esc(nextSt ? nextSt.label : 'Gudang')}</strong>.`,
          actionLabel: 'Ya, Kirim Sekarang',
          actionClass: 'btn-ok',
          onConfirm: () => finishStep(b, r)
        });
      };
      document.getElementById('mCancelFin').onclick = closeModal;
      document.getElementById('mAllGood').onclick = () => confirmFinish(curJo.qty_produksi, 0);
      document.getElementById('mSaveCustomQty').onclick = () => {
        const b = Math.max(0, parseInt(document.getElementById('inpQtyBaik').value, 10) || 0);
        const r = Math.max(0, parseInt(document.getElementById('inpQtyRej').value, 10) || 0);
        confirmFinish(b, r);
      };
    };

    const bGdgT = document.getElementById('btnGdgTerima');
    if (bGdgT) bGdgT.onclick = () => {
      confirmProdAction({
        title: 'Terima Barang di Gudang?',
        jo: curJo,
        detail: 'Konfirmasi bahwa fisik barang sudah diterima di Gudang Kirim.',
        actionLabel: 'Ya, Kirim Sekarang',
        actionClass: 'btn-primary',
        onConfirm: () => {
          captureUndo();
          curJo.gudang_diterima = true;
          step.status = 'DIKERJAKAN';
          addLog('TERIMA GUDANG', curJo.job_order_no, 'Barang diterima di Gudang Kirim.', 'Gudang');
          saveState(); render(); showToast('Barang diterima di Gudang.', true);
        }
      });
    };
    const bGdgK = document.getElementById('btnGdgKirim');
    if (bGdgK) bGdgK.onclick = () => {
      const totalRej = curJo.steps.reduce((acc, st) => acc + (Number(st.qtyReject) || 0), 0);
      const lastProdStep = [...curJo.steps].reverse().find(s => s.status === 'SELESAI' && s.divisi !== 'Gudang' && ((Number(s.qtyBaik) || 0) > 0 || (Number(s.qtyReject) || 0) > 0));
      const finalBaik = lastProdStep ? (Number(lastProdStep.qtyBaik) || 0) : Math.max(0, curJo.qty_produksi - totalRej);
      confirmProdAction({
        title: 'Kirim Barang ke Customer?',
        jo: curJo,
        detail: `Total dikirim: <strong class="tnum">${fmtNum(finalBaik)} pcs</strong>${totalRej ? ` (Akumulasi Reject: ${fmtNum(totalRej)} pcs)` : ''}.<br>Status JO akan ditutup sebagai <strong>✓ TERKIRIM</strong> dan masuk daftar GR2.`,
        actionLabel: 'Ya, Kirim Sekarang',
        actionClass: 'btn-ok',
        onConfirm: () => {
          captureUndo();
          curJo.terkirim = true;
          curJo.qty_reject_akhir = totalRej;
          curJo.qty_baik_akhir = finalBaik;
          step.status = 'SELESAI';
          step.qtyBaik = finalBaik;
          step.qtyReject = 0;
          step.selesaiJam = nowTime();
          addLog('KIRIM', curJo.job_order_no, `Barang terkirim ${fmtNum(finalBaik)} pcs${totalRej ? ` (akumulasi reject ${fmtNum(totalRej)} pcs)` : ''} — siap GR2 ECOUNT.`, 'Gudang');
          saveState(); render(); showToast(`${curJo.flight_no} resmi TERKIRIM (${fmtNum(finalBaik)} pcs) & masuk daftar GR2.`, true);
        }
      });
    };
  }

  // Event handler Cari / Kamera
  if (state.hpSubTab === 'cari') {
    const sInp = document.getElementById('hpSearchInp');
    if (sInp) sInp.oninput = () => { state.hpSearchQuery = sInp.value; render(); const x = document.getElementById('hpSearchInp'); if (x) { x.focus(); x.setSelectionRange(x.value.length, x.value.length); } };
    const bClr = document.getElementById('btnHpClearQ');
    if (bClr) bClr.onclick = () => { state.hpSearchQuery = ''; render(); };
    el.querySelectorAll('[data-pick-hp]').forEach(c => c.onclick = () => tryOpenJoInHp(c.dataset.pickHp));

    const bHpScan = document.getElementById('btnHpScanJo');
    if (bHpScan) bHpScan.onclick = () => openJoScanModal('hp');
  }
}
