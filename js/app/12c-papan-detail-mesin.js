'use strict';

// ============================================================
// 12C. HALAMAN DETAIL MESIN (TOMBOL BACK BESAR & NOMOR JO UTAMA)
// ============================================================

(function initPapanDetailMesin() {
  const PP = (window.PP = window.PP || {});

  PP.renderDetailMesin = function renderDetailMesin(el, readyJos) {
    const areaObj = PP.AREAS.find(a => a.id === state.ppArea) || PP.AREAS[1];
    const mName = areaObj.machines.includes(state.ppMachine) ? state.ppMachine : areaObj.machines[0];
    const machineMap = PP.buildMachineData(readyJos);
    const d = machineMap[`${areaObj.id}::${mName}`];
    const kap = PP.config.kapasitasJam || 6;
    const shiftInfo = PP.SHIFTS[PP.config.shiftAktif || 1];
    const mState = PP.statusTile(d);
    const mId = PP.mesinId(areaObj.id, mName);
    const info = PP.infoMesin(mId);
    const pcsTipe = areaObj.id === 'Hot Cut & Fold' ? PP.pcsHotCut(readyJos)[mName] : null;
    const areaCfg = PP.config.areas[areaObj.id];

    const scaleMax = Math.max(kap * 1.15, d.totalJam * 1.05, 1);
    const kapPos = Math.min(96, (kap / scaleMax) * 100);
    const segs = [];
    let cursor = 0;

    if (d.running) {
      segs.push({
        w: (d.running.dur.jam / scaleMax) * 100,
        bg: mState === 'berhenti' ? '#D3111F' : '#B50E1B',
        fg: '#FFFFFF',
        label: d.running.jo.job_order_no || d.running.jo.flight_no
      });
      cursor += d.running.dur.jam;
    }

    const qColors = { P1: '#FCA5A5', P2: '#FDBA74', P3: '#FDE047', P4: '#86EFAC' };
    const allQueueHtml = d.queue.map((item, idx) => {
      const p = PP.safePrio(item.jo);
      const startH = cursor;
      const endH = cursor + item.dur.jam;
      const over = endH > kap;
      segs.push({ w: (item.dur.jam / scaleMax) * 100, bg: qColors[p] || '#E5E7EB', fg: '#231A20', label: p });
      cursor = endH;

      return `
        <tr class="${over ? 'over' : ''}" data-pp-jo="${PP.safeEsc(item.jo.job_order_no)}" style="cursor:pointer">
          <td class="pp-tnum"><strong>${idx + 1}</strong></td>
          <td><span class="pp-p pp-${p}">${p}</span></td>
          <td>
            <strong class="pp-tnum" style="color:var(--pp-accent)">${PP.safeEsc(item.jo.job_order_no || '-')}</strong>
            <div style="font-size:11px;color:var(--pp-muted)">Flight: ${PP.safeEsc(item.jo.flight_no || '-')}</div>
            ${PP.isStoppedJo(item.jo) ? '<span class="tn-warn">Berhenti</span>' : ''}
            ${PP.TINTA_AREAS.includes(areaObj.id) && PP.normTinta(item.jo.tinta) ? PP.tintaBadge(item.jo.tinta) : ''}
            ${PP.TINTA_AREAS.includes(areaObj.id) && item.jo.tinta && info.tinta && !PP.tintaCocok(item.jo.tinta, info.tinta) ? '<span class="tn-warn">Tinta beda dari mesin</span>' : ''}
          </td>
          <td style="max-width:190px">
            <div class="pp-trunc" style="font-weight:600">${PP.safeEsc(item.jo.customer_name || '-')}</div>
            <div class="pp-trunc" style="font-size:11px;color:var(--pp-muted)">${PP.safeEsc(item.jo.size_spec || item.dur.specTeks)} · ${PP.safeEsc(PP.getRouteLabel(item.jo))}</div>
          </td>
          <td class="pp-tnum">${PP.safeNum(item.jo.qty_produksi)}</td>
          <td class="pp-tnum"><strong>${PP.fmtJam(item.dur.jam)} jam</strong><div style="font-size:11px;color:var(--pp-muted)">${item.dur.menit} mnt</div></td>
          <td class="pp-tnum" style="font-weight:700;color:${over ? 'var(--pp-err-tx)' : 'var(--pp-ink)'}">${PP.fmtClock(shiftInfo.start, startH)}–${PP.fmtClock(shiftInfo.start, endH)}</td>
          <td class="pp-tnum">${PP.safeDate(item.jo.delivery_date)}</td>
          <td><button type="button" class="btn btn-sm btn-primary">Detail</button></td>
        </tr>`;
    });

    const qKey = `Q_${areaObj.id}_${mName}`;
    const qLimit = PP.MAX_QUEUE_ROWS || 10;
    const qExpanded = !!state.ppExpandedCols[qKey];
    const qHasMore = allQueueHtml.length > qLimit;
    const shownRows = (qHasMore && !qExpanded) ? allQueueHtml.slice(0, qLimit) : allQueueHtml;
    const qHidden = allQueueHtml.length - shownRows.length;

    const overJam = d.totalJam - kap;
    const capText = overJam > 0
      ? `Overload +${PP.fmtJam(overJam)} jam (${PP.fmtJam(d.totalJam)} / ${kap} jam)`
      : `Sisa ${PP.fmtJam(kap - d.totalJam)} jam (${PP.fmtJam(d.totalJam)} / ${kap} jam)`;

    el.innerHTML = `
      <div class="pp-wrap">
        <div class="pp-back-bar">
          <button type="button" class="pp-back-btn" id="ppBackBoard">
            <span class="pp-back-ico" aria-hidden="true">←</span>
            <span>Kembali ke Papan Produksi</span>
          </button>
          <span class="pp-crumb">Area: <strong>${PP.safeEsc(areaObj.id)}</strong> · Jalur aktif = ${areaCfg.jalur}</span>
        </div>

        <div class="pp-head">
          <div>
            <h2 class="pp-title">${PP.safeEsc(areaObj.id)} · ${PP.safeEsc(mName)}</h2>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
            <span style="background:var(--pp-surface);border:1px solid var(--pp-border);border-radius:999px;padding:6px 13px;font-size:12.5px;font-weight:600">
              Kapasitas ${kap} jam · ${shiftInfo.label} (${shiftInfo.rentang})
            </span>
            ${PP.TINTA_AREAS.includes(areaObj.id) ? `<span style="font-size:12.5px;font-weight:600">Tinta: ${PP.tintaBadge(info.tinta)}</span>` : ''}
            ${info.aktif && PP.bolehLaporMesin(areaObj.id) ? `<button type="button" class="btn btn-sm pp-btn-danger" id="ppStopMesin">■ Hentikan (Kendala) Mesin</button>` : ''}
            <button type="button" class="btn btn-sm" id="ppDetailRumus">⚙ Ubah Rumus</button>
          </div>
        </div>

        <div class="pp-tabs">
          ${areaObj.machines.map(m => {
            const md = machineMap[`${areaObj.id}::${m}`];
            const st = PP.statusTile(md);
            return `
              <button type="button" class="pp-tab ${m===mName?'active':''}" data-pp-tab="${PP.safeEsc(m)}">
                <span class="pp-dot pp-dot-${st}"></span>
                <span>${PP.safeEsc(m)}</span>
                <span class="pp-tnum" style="font-size:11px;opacity:.85">${PP.fmtJam(md.totalJam)}j</span>
              </button>`;
          }).join('')}
        </div>

        ${info.aktif ? '' : `
          <div class="pp-mesin-off ${info.status === 'STANDBY' ? 'is-standby' : ''}">
            <strong>${PP.safeEsc(info.label)}</strong>
            ${info.kendala ? `<div>${PP.safeEsc(info.kendala)}</div>` : ''}
            ${info.kendalaOleh ? `<div class="pp-tnum">Dilaporkan ${PP.safeEsc(info.kendalaOleh)}, ${PP.safeEsc(info.kendalaWaktu)}</div>` : ''}
            <div>Mesin diaktifkan lagi oleh PPIC di Antrean Mesin → Pengaturan Mesin.</div>
          </div>`}

        <div class="pp-detail-grid">
          <div class="pp-detail-main">
            <div class="pp-panel">
              <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px">
                <h3 style="margin:0">Kapasitas hari ini</h3>
                <strong class="pp-tnum" style="color:${overJam>0?'var(--pp-err-tx)':'var(--pp-ok-tx)'}">${capText}</strong>
              </div>
              <div class="pp-capbar">
                ${segs.map(g => `<div class="pp-capseg" style="width:${g.w.toFixed(2)}%;background:${g.bg};color:${g.fg}">${g.w>7?PP.safeEsc(g.label):''}</div>`).join('')}
                <div class="pp-caplimit" style="left:${kapPos.toFixed(1)}%"></div>
              </div>
              <div class="pp-capaxis pp-tnum">
                <span style="position:absolute;left:0">${PP.fmtClock(shiftInfo.start, 0)}</span>
                <span style="position:absolute;left:${kapPos.toFixed(1)}%;transform:translateX(-50%);font-weight:700;color:var(--pp-ink)">Batas ${kap} jam</span>
              </div>
            </div>

            <div class="pp-panel" style="border-left:5px solid ${mState==='jalan'?'#16A34A':mState==='berhenti'?'#D3111F':'#9CA3AF'}">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px">
                <h3 style="margin:0">Sedang dikerjakan</h3>
                ${d.running ? `<button type="button" class="btn btn-sm btn-primary" data-pp-jo="${PP.safeEsc(d.running.jo.job_order_no)}">Buka &amp; Konfirmasi</button>` : ''}
              </div>
              ${d.running ? `
                <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;cursor:pointer" data-pp-jo="${PP.safeEsc(d.running.jo.job_order_no)}">
                  <div>
                    <div class="pp-kpi-lbl">No. JO &amp; Prioritas</div>
                    <strong class="pp-tnum" style="color:var(--pp-accent);font-size:15px">${PP.safeEsc(d.running.jo.job_order_no || '-')}</strong>
                    <span class="pp-p pp-${PP.safePrio(d.running.jo)}" style="margin-left:5px">${PP.safePrio(d.running.jo)}</span>
                    <div style="font-size:11.5px;color:var(--pp-muted);margin-top:2px">Flight: ${PP.safeEsc(d.running.jo.flight_no || '-')}</div>
                  </div>
                  <div><div class="pp-kpi-lbl">Customer</div><strong class="pp-trunc">${PP.safeEsc(d.running.jo.customer_name || '-')}</strong></div>
                  <div><div class="pp-kpi-lbl">Qty &amp; Waktu</div><strong class="pp-tnum">${PP.safeNum(d.running.jo.qty_produksi)} pcs</strong><div style="font-size:12px;color:var(--pp-info-tx)">${PP.safeEsc(d.running.dur.labelSingkat)}</div></div>
                  <div><div class="pp-kpi-lbl">Width Spec &amp; Tenggat</div><strong class="pp-tnum">${PP.safeEsc(d.running.jo.size_spec || d.running.dur.specTeks)}</strong><div style="font-size:12px">${PP.safeDate(d.running.jo.delivery_date)}</div></div>
                </div>
              ` : `<div style="color:var(--pp-muted);font-size:13px">Mesin kosong. Klik salah satu JO di antrean bawah untuk mulai konfirmasi pengerjaan.</div>`}
            </div>

            <div class="pp-panel">
              <h3>Antrean di mesin ini (${d.queue.length})</h3>
              ${d.queue.length ? `
                <div class="pp-tbl-wrap">
                  <table class="pp-tbl" data-no-limit="true">
                    <thead><tr><th>#</th><th>Prio</th><th>No. JO / Flight</th><th>Customer &amp; Spec</th><th>Qty</th><th>Durasi</th><th>Est. Jam</th><th>Tenggat</th><th></th></tr></thead>
                    <tbody>${shownRows.join('')}</tbody>
                  </table>
                </div>
                ${qHasMore ? `
                  <button type="button" class="pp-more-btn" id="ppExpandQueue" style="margin-top:10px">
                    ${qExpanded ? `Tampilkan lebih sedikit (${qLimit} baris) ▴` : `Lihat ${qHidden} antrean lainnya ▾`}
                  </button>` : ''}
                <div style="font-size:11.5px;color:var(--pp-muted);margin-top:8px">Baris merah muda = melewati batas ${kap} jam shift. Klik baris untuk detail &amp; konfirmasi.</div>
              ` : `<div style="color:var(--pp-muted);font-size:13px">Antrean kosong.</div>`}
            </div>
          </div>

          <div class="pp-detail-side">
            <div class="pp-panel">
              <h3>Ringkasan mesin</h3>
              <div class="pp-side-kpis">
                <div class="pp-side-kpi"><div class="pp-kpi-lbl">Total beban</div><div class="pp-kpi-val pp-tnum">${PP.fmtJam(d.totalJam)}j</div></div>
                <div class="pp-side-kpi"><div class="pp-kpi-lbl">Antrean</div><div class="pp-kpi-val pp-tnum">${d.queue.length} JO</div></div>
                ${pcsTipe ? `<div class="pp-side-kpi"><div class="pp-kpi-lbl">Label sekarang</div><div class="pp-kpi-val pp-tnum" style="font-size:16px">${PP.safeNum(pcsTipe.kini)} pcs</div></div>
                <div class="pp-side-kpi"><div class="pp-kpi-lbl">Label akan datang</div><div class="pp-kpi-val pp-tnum" style="font-size:16px">${PP.safeNum(pcsTipe.nanti)} pcs</div></div>` : ''}
                <div class="pp-side-kpi"><div class="pp-kpi-lbl">Jalur aktif</div><div class="pp-kpi-val pp-tnum">${areaCfg.jalur}</div></div>
                <div class="pp-side-kpi"><div class="pp-kpi-lbl">Speed</div><div class="pp-kpi-val pp-tnum" style="font-size:16px">${areaCfg.speedMPerMenit} m/m</div></div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    document.getElementById('ppBackBoard').onclick = () => { state.ppView = 'BOARD'; renderPapan(el); };
    const btnStopM = document.getElementById('ppStopMesin');
    if (btnStopM) btnStopM.onclick = () => PP.laporKendalaMesin(mId);
    document.getElementById('ppDetailRumus').onclick = () => PP.openFormulaSettingsModal(() => renderPapan(el));

    const btnExpQ = document.getElementById('ppExpandQueue');
    if (btnExpQ) {
      btnExpQ.onclick = () => {
        state.ppExpandedCols[qKey] = !state.ppExpandedCols[qKey];
        renderPapan(el);
      };
    }

    el.querySelectorAll('[data-pp-tab]').forEach(t => {
      t.onclick = () => { state.ppMachine = t.dataset.ppTab; renderPapan(el); };
    });

    el.querySelectorAll('[data-pp-jo]').forEach(row => {
      row.onclick = () => PP.openJoDetailModal(row.dataset.ppJo, el);
    });
  };
})();