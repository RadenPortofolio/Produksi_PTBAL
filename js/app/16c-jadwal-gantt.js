'use strict';

// ============================================================
// 16C. JADWAL: GANTT CHART PER MESIN & KALENDER
//      Dihitung dari antrean + rumus durasi, tidak perlu input tambahan.
// ============================================================

(function initJadwalGantt() {
  const PP = window.PP;
  const E = s => PP.safeEsc(s);
  PP.HARI_LIBUR = [0];             // 0 = Minggu, 6 = Sabtu
  const LEBAR_HARI = 128;          // px per hari di Gantt
  const HARI = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
  const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const JW = { mode: 'gantt', area: 'Semua', rentang: 7, bulan: '', isi: 'tenggat', hari: '' };

  const dow = iso => new Date(iso + 'T00:00:00Z').getUTCDay();
  const libur = iso => PP.HARI_LIBUR.includes(dow(iso));
  const kapasitas = () => Math.max(1, Number(PP.config.kapasitasJam) || 6);

  // Jam kerja yang sudah lewat hari ini
  function jamSekarang() {
    const sh = PP.SHIFTS[PP.config.shiftAktif] || PP.SHIFTS[1], n = new Date();
    return Math.min(kapasitas(), Math.max(0, n.getHours() + n.getMinutes() / 60 - sh.start));
  }

  // Ubah "jam kerja ke-x sejak hari kerja pertama" jadi potongan per tanggal
  function potongan(mulai, jam, hariKerja) {
    const kap = kapasitas(), out = [];
    let t = mulai, sisa = jam;
    while (sisa > 0.001) {
      const i = Math.floor(t / kap + 1e-9), tgl = hariKerja(i), awal = t - i * kap, isi = Math.min(sisa, kap - awal);
      out.push({ tgl, awal, isi });
      t += isi; sisa -= isi;
    }
    return out;
  }

  PP.susunJadwal = function susunJadwal() {
    const siap = state.jos.filter(j => !j.terkirim && j.readiness === 'SIAP');
    const map = PP.buildMachineData(siap);
    const cache = [];
    const hariKerja = i => {
      while (cache.length <= i) {
        let d = cache.length ? addDaysIso(cache[cache.length - 1], 1) : TODAY_ISO;
        while (libur(d)) d = addDaysIso(d, 1);
        cache.push(d);
      }
      return cache[i];
    };
    const awalHari = libur(TODAY_ISO) ? 0 : jamSekarang();
    const baris = [];
    PP.AREAS.forEach(a => a.machines.forEach(m => {
      const b = map[`${a.id}::${m}`], id = PP.mesinId(a.id, m);
      const row = { area: a.id, machine: m, id, info: b.info, batang: [], tahan: [] };
      let t = awalHari;
      [b.running, ...b.queue].filter(Boolean).forEach(it => {
        const jalan = PP.isRunningJo(it.jo);
        if (!b.info.aktif || PP.isStoppedJo(it.jo)) { row.tahan.push(it.jo); return; }
        let jam = Math.max(0.1, it.dur.jam);
        const st = it.jo.steps[PP.getCurStepIdx(it.jo)];
        const mulai = st && st.mulai_iso ? new Date(st.mulai_iso) : null;
        if (jalan && mulai && mulai.toDateString() === new Date().toDateString()) jam = Math.max(0.25, jam - Math.max(0, (Date.now() - mulai) / 3600000));
        const seg = potongan(t, jam, hariKerja);
        t += jam;
        const akhir = seg[seg.length - 1].tgl;
        row.batang.push({ jo: it.jo, jalan, seg, jam, akhir, telat: !!it.jo.delivery_date && akhir > it.jo.delivery_date });
      });
      baris.push(row);
    }));
    return { baris, belumMesin: siap.filter(j => PP.getStage(j) === 'ANTRE') };
  };

  function areaBoleh() {
    const a = window.PTBAL_ACCESS ? window.PTBAL_ACCESS.getAccess() : { isMaster: true };
    if (a.isTlProd && a.prodArea !== 'ALL') return [a.prodArea];
    if (a.isTlFin) return ['Ultra Sonic', 'Hot Cut & Fold'];
    return PP.AREAS.map(x => x.id);
  }

  function htmlGantt(data) {
    const hari = Array.from({ length: JW.rentang }, (_, i) => addDaysIso(TODAY_ISO, i));
    const kap = kapasitas(), akhirLayar = hari[hari.length - 1];
    const baris = data.baris.filter(r => JW.area === 'Semua' ? (r.batang.length || r.tahan.length || !r.info.aktif) : r.area === JW.area);
    if (!baris.length) return '<div class="empty-box"><strong>Belum ada JO siap di mesin.</strong><div style="margin-top:6px;font-size:13px">JO muncul di sini setelah material siap dan mesinnya diatur.</div></div>';
    return `
      <div class="jd-scroll" tabindex="0" aria-label="Gantt chart jadwal mesin">
        <div class="jd-gantt" style="--hari:${hari.length};--lebar:${LEBAR_HARI}px">
          <div class="jd-head">
            <div class="jd-nama">Mesin</div>
            ${hari.map(h => `<div class="jd-tgl ${libur(h) ? 'is-libur' : ''} ${h === TODAY_ISO ? 'is-kini' : ''}">${HARI[dow(h)]} <strong>${Number(h.slice(8))}</strong></div>`).join('')}
          </div>
          ${baris.map(r => {
            const lewat = r.batang.filter(b => b.seg[0].tgl > akhirLayar).length;
            return `
            <div class="jd-row ${r.info.aktif ? '' : 'is-off'}">
              <div class="jd-nama">
                <strong>${E(r.id)}</strong> ${PP.TINTA_AREAS.includes(r.area) && r.info.tinta ? PP.tintaBadge(r.info.tinta) : ''}
                ${r.info.aktif ? '' : `<div class="tn-warn">${E(r.info.label)}</div>`}
                ${r.tahan.length ? `<div class="am-kecil">${r.tahan.length} JO tertahan</div>` : ''}
                ${lewat ? `<div class="am-kecil">+${lewat} JO setelah rentang ini</div>` : ''}
              </div>
              <div class="jd-lajur">
                ${hari.map((h, i) => libur(h) ? `<span class="jd-libur" style="left:${i * LEBAR_HARI}px"></span>` : '').join('')}
                ${r.batang.map(b => b.seg.map((s, n) => {
                  const i = hari.indexOf(s.tgl);
                  if (i < 0) return '';
                  const w = Math.max(5, s.isi / kap * LEBAR_HARI - 2);
                  const teks = `${b.jo.job_order_no} · ${b.jo.customer_name || '-'} · ${PP.safeNum(b.jo.qty_produksi)} pcs · ${PP.fmtJam(b.jam)} jam · selesai ${PP.safeDate(b.akhir)} · kirim ${PP.safeDate(b.jo.delivery_date)}${b.telat ? ' · TERANCAM TELAT' : ''}`;
                  return `<button type="button" class="jd-bar ${b.telat ? 'is-telat' : b.jalan ? 'is-jalan' : ''}" data-jd-jo="${E(b.jo.job_order_no)}" title="${E(teks)}" aria-label="${E(teks)}"
                    style="left:${(i + s.awal / kap) * LEBAR_HARI + 1}px;width:${w}px">${n === 0 && w > 44 ? E(b.jo.flight_no || b.jo.job_order_no) : ''}</button>`;
                }).join('')).join('')}
              </div>
            </div>`;
          }).join('')}
        </div>
      </div>
      <div class="jd-legenda">
        <span><i class="is-jalan"></i> Sedang jalan</span><span><i></i> Rencana</span><span><i class="is-telat"></i> Selesai lewat tanggal kirim</span>
      </div>`;
  }

  function htmlKalender(data) {
    if (!JW.bulan) JW.bulan = TODAY_ISO.slice(0, 7);
    const [y, m] = JW.bulan.split('-').map(Number);
    const awal = `${JW.bulan}-01`, jumlah = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const boleh = areaBoleh();
    const rencana = new Map();
    data.baris.forEach(r => r.batang.forEach(b => rencana.set(b.jo.job_order_no, b)));
    const perHari = {};
    state.jos.filter(j => !j.terkirim).forEach(j => {
      const b = rencana.get(j.job_order_no);
      const area = b ? PP.resolveAreaMachine(j).area : PP.detectArea(j);
      if (JW.area !== 'Semua' ? area !== JW.area : !boleh.includes(area)) return;
      const tgl = JW.isi === 'selesai' ? (b && b.akhir) : j.delivery_date;
      if (tgl) (perHari[tgl] = perHari[tgl] || []).push({ jo: j, telat: (b && b.telat) || PP.safeLate(j) });
    });
    const chip = x => `<button type="button" class="jd-chip ${x.telat ? 'is-telat' : ''}" data-jd-jo="${E(x.jo.job_order_no)}" title="${E(`${x.jo.job_order_no} · ${x.jo.customer_name || '-'}`)}">${E(x.jo.flight_no || x.jo.job_order_no)}</button>`;
    const sel = [];
    for (let i = 0; i < dow(awal); i++) sel.push('<div class="jd-sel is-kosong"></div>');
    for (let t = 1; t <= jumlah; t++) {
      const iso = `${JW.bulan}-${String(t).padStart(2, '0')}`, isi = perHari[iso] || [];
      sel.push(`<div class="jd-sel ${libur(iso) ? 'is-libur' : ''} ${iso === TODAY_ISO ? 'is-kini' : ''}">
        <div class="jd-no pp-tnum">${t}</div>
        ${isi.slice(0, 3).map(chip).join('')}
        ${isi.length ? `<button type="button" class="jd-lagi ${isi.length > 3 ? '' : 'is-hp'}" data-jd-hari="${iso}">${isi.length} JO</button>` : ''}
      </div>`);
    }
    while (sel.length % 7) sel.push('<div class="jd-sel is-kosong"></div>');
    const pilih = perHari[JW.hari] || [];
    return `
      <div class="jd-bulan">
        <button type="button" class="btn btn-sm" data-jd-bln="-1" aria-label="Bulan sebelumnya">‹</button>
        <strong>${BULAN[m - 1]} ${y}</strong>
        <button type="button" class="btn btn-sm" data-jd-bln="1" aria-label="Bulan berikutnya">›</button>
        <div class="pp-chips" style="margin-left:auto">
          <button type="button" class="pp-chip ${JW.isi === 'tenggat' ? 'active' : ''}" data-jd-isi="tenggat">Tanggal kirim</button>
          <button type="button" class="pp-chip ${JW.isi === 'selesai' ? 'active' : ''}" data-jd-isi="selesai">Rencana selesai di mesin</button>
        </div>
      </div>
      <div class="jd-kal"><div class="jd-kalhead">${HARI.map(h => `<span>${h}</span>`).join('')}</div><div class="jd-kalbody">${sel.join('')}</div></div>
      ${pilih.length ? `<div class="jd-panel" id="jdPanel"><strong>${PP.safeDate(JW.hari)} · ${pilih.length} JO</strong><div class="pp-chips" style="margin-top:8px">${pilih.map(chip).join('')}</div></div>` : ''}`;
  }

  window.renderJadwal = function renderJadwal(el) {
    const boleh = areaBoleh();
    if (JW.area !== 'Semua' && !boleh.includes(JW.area)) JW.area = 'Semua';
    const data = PP.susunJadwal();
    data.baris = data.baris.filter(r => boleh.includes(r.area));
    const bar = data.baris.flatMap(r => r.batang), telat = bar.filter(b => b.telat).length;
    const lama = el.querySelector('.jd-scroll'), geser = lama ? lama.scrollLeft : 0;

    el.innerHTML = `
      <div class="pp-wrap">
        <div class="pp-head">
          <div>
            <div class="pp-subline">Perkiraan dari antrean dan rumus durasi · ${kapasitas()} jam kerja per hari · Minggu libur</div>
            <h2 class="pp-title">Jadwal Produksi</h2>
          </div>
          <div class="pp-kpis">
            <div class="pp-kpi" style="cursor:default"><div class="pp-kpi-lbl">JO terjadwal</div><div class="pp-kpi-val pp-tnum">${bar.length}</div></div>
            <div class="pp-kpi" style="cursor:default"><div class="pp-kpi-lbl">Terancam telat</div><div class="pp-kpi-val pp-tnum" style="color:var(--pp-err-tx)">${telat}</div></div>
            <div class="pp-kpi" style="cursor:default"><div class="pp-kpi-lbl">Siap, belum ada mesin</div><div class="pp-kpi-val pp-tnum">${data.belumMesin.length}</div></div>
          </div>
        </div>
        <div class="pp-toolbar">
          <div class="pp-chips">
            <button type="button" class="pp-chip ${JW.mode === 'gantt' ? 'active' : ''}" data-jd-mode="gantt">Gantt chart</button>
            <button type="button" class="pp-chip ${JW.mode === 'kalender' ? 'active' : ''}" data-jd-mode="kalender">Kalender</button>
          </div>
          <select class="pp-select" id="jdArea" aria-label="Area">${['Semua', ...boleh].map(a => `<option value="${E(a)}" ${a === JW.area ? 'selected' : ''}>${a === 'Semua' ? 'Semua area' : E(a)}</option>`).join('')}</select>
          ${JW.mode === 'gantt' ? `<div class="pp-chips">${[7, 14, 30].map(n => `<button type="button" class="pp-chip ${JW.rentang === n ? 'active' : ''}" data-jd-rentang="${n}">${n} hari</button>`).join('')}</div>` : ''}
        </div>
        ${JW.mode === 'gantt' ? htmlGantt(data) : htmlKalender(data)}
      </div>`;

    const ulang = () => renderJadwal(el);
    const baru = el.querySelector('.jd-scroll');
    if (baru) baru.scrollLeft = geser;
    el.querySelectorAll('[data-jd-mode]').forEach(b => b.onclick = () => { JW.mode = b.dataset.jdMode; ulang(); });
    el.querySelectorAll('[data-jd-rentang]').forEach(b => b.onclick = () => { JW.rentang = Number(b.dataset.jdRentang); ulang(); });
    el.querySelectorAll('[data-jd-isi]').forEach(b => b.onclick = () => { JW.isi = b.dataset.jdIsi; JW.hari = ''; ulang(); });
    el.querySelectorAll('[data-jd-bln]').forEach(b => b.onclick = () => {
      const [y, m] = JW.bulan.split('-').map(Number);
      JW.bulan = new Date(Date.UTC(y, m - 1 + Number(b.dataset.jdBln), 1)).toISOString().slice(0, 7);
      JW.hari = ''; ulang();
    });
    el.querySelectorAll('[data-jd-hari]').forEach(b => b.onclick = () => {
      JW.hari = b.dataset.jdHari; ulang();
      const p = document.getElementById('jdPanel');
      if (p) p.scrollIntoView({ block: 'nearest' });
    });
    el.querySelectorAll('[data-jd-jo]').forEach(b => b.onclick = () => PP.openJoDetailModal(b.dataset.jdJo, el));
    document.getElementById('jdArea').onchange = e => { JW.area = e.target.value; ulang(); };
  };
})();
