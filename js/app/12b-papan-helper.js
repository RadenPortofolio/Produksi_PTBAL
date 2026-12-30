'use strict';

// ============================================================
// 12B. HELPER PAPAN PRODUKSI (TAHAP, MESIN, ANTREAN, FORMAT)
// ============================================================

(function initPapanHelper() {
  const PP = (window.PP = window.PP || {});

  PP.safeEsc = s => (typeof esc === 'function') ? esc(s) : String(s ?? '');
  PP.safeNum = n => (typeof fmtNum === 'function') ? fmtNum(n) : Number(n || 0).toLocaleString('id-ID');
  PP.safeDate = d => (typeof fmtDate === 'function') ? fmtDate(d) : (d || '-');
  PP.safePrio = jo => (typeof calcPriority === 'function') ? calcPriority(jo, state.priorityDays) : 'P4';
  PP.safeLate = jo => (typeof isLate === 'function') ? isLate(jo) : false;

  PP.isStoppedJo = jo => Array.isArray(jo.steps) && jo.steps.some(s => s.status === 'BERHENTI');
  PP.isRunningJo = jo => Array.isArray(jo.steps) && jo.steps.some(s => s.status === 'DIKERJAKAN');
  PP.getCurStepIdx = jo => Array.isArray(jo.steps) ? jo.steps.findIndex(s => s.status !== 'SELESAI') : -1;

  PP.fmtJam = function fmtJam(h) {
    return (Math.round((h || 0) * 10) / 10).toLocaleString('id-ID', { maximumFractionDigits: 1 });
  };

  PP.fmtClock = function fmtClock(startHour, offsetH) {
    const m = Math.round((startHour + offsetH) * 60);
    const hh = Math.floor(m / 60) % 24;
    const mm = m % 60;
    return `${String(hh).padStart(2, '0')}.${String(mm).padStart(2, '0')}`;
  };

  PP.getRouteLabel = function getRouteLabel(jo) {
    if (jo.spec_route && String(jo.spec_route).trim()) return String(jo.spec_route).trim();
    if (Array.isArray(jo.steps) && jo.steps.length) {
      return jo.steps.map(s => s.detail || s.label || s.divisi).join(' >> ');
    }
    return '-';
  };

  // Tentukan posisi kolom JO di papan (ANTRE / MESIN / QC / LOGISTIK)
  PP.getStage = function getStage(jo) {
    if (jo.terkirim) return 'TERKIRIM';
    if (jo.readiness !== 'SIAP') return 'BELUM_SIAP';

    const idx = PP.getCurStepIdx(jo);
    if (idx === -1) return 'LOGISTIK';

    const cur = jo.steps[idx];
    const div = String(cur.divisi || '').toLowerCase();
    if (div.includes('qc')) return 'QC';
    if (div.includes('gudang') || div.includes('logistik') || div.includes('pack')) return 'LOGISTIK';

    const mRaw = String(jo.mesin || '').trim();
    const belumAdaMesin = !mRaw || mRaw.startsWith('00');
    if (belumAdaMesin && !PP.isRunningJo(jo) && !div.includes('finish')) return 'ANTRE';

    return 'MESIN';
  };

  // Petakan JO ke Area & nama Mesin yang tepat
  PP.resolveAreaMachine = function resolveAreaMachine(jo) {
    const idx = PP.getCurStepIdx(jo);
    const cur = idx >= 0 ? jo.steps[idx] : null;
    const div = String(cur ? cur.divisi : '').toLowerCase();

    if (div.includes('finish')) return PP.locFinishing(jo);

    const area = PP.detectArea(jo);
    const daftar = PP.AREAS_LENGKAP || PP.AREAS;
    const areaObj = daftar.find(a => a.id === area) || daftar[1];
    const mTxt = String(jo.mesin || '').trim();

    // Cocokkan nomor dulu: "Flexo - Mesin 10" jangan terbaca sebagai "Mesin 1"
    const tepat = areaObj.machines.find(m => PP.mesinId(areaObj.id, m).toLowerCase() === PP.idMesinJo(jo).toLowerCase());
    if (tepat) return { area: areaObj.id, machine: tepat };
    const numMatch = mTxt.match(/\d+/);
    if (numMatch) {
      const num = parseInt(numMatch[0], 10);
      const exact = `Mesin ${num}`;
      if (areaObj.machines.includes(exact)) return { area: areaObj.id, machine: exact };
      return { area: areaObj.id, machine: areaObj.machines[(num - 1) % areaObj.machines.length] };
    }
    return { area: areaObj.id, machine: areaObj.machines[0] };
  };

  // Titik status mesin: berhenti > jalan > standby > kosong
  PP.statusTile = d => d.stopped ? 'berhenti' : d.running ? 'jalan' : (d.info && !d.info.aktif) ? 'standby' : 'kosong';

  // Susun beban & antrean semua mesin dari daftar JO siap
  PP.buildMachineData = function buildMachineData(readyJos) {
    const map = {};
    PP.AREAS.forEach(a => {
      a.machines.forEach(m => {
        map[`${a.id}::${m}`] = { running: null, queue: [], stopped: false, totalJam: 0 };
      });
    });

    readyJos.forEach(jo => {
      if (PP.getStage(jo) !== 'MESIN') return;
      const loc = PP.resolveAreaMachine(jo);
      const bucket = map[`${loc.area}::${loc.machine}`];
      if (!bucket) return;

      const dur = PP.hitungDurasiJo(jo, loc.area);
      const item = { jo, dur };

      if (PP.isStoppedJo(jo)) bucket.stopped = true;
      if (PP.isRunningJo(jo) && !bucket.running) bucket.running = item;
      else bucket.queue.push(item);

      bucket.totalJam += dur.jam;
    });

    Object.entries(map).forEach(([key, b]) => {
      const [area, machine] = key.split('::');
      b.info = PP.infoMesin(PP.mesinId(area, machine));
      if (b.info.status === 'KENDALA' || b.info.status === 'PERBAIKAN') b.stopped = true;
      b.queue.sort((x, y) =>
        PP.safePrio(x.jo).localeCompare(PP.safePrio(y.jo)) ||
        String(x.jo.delivery_date || '').localeCompare(String(y.jo.delivery_date || ''))
      );
      b.totalJam = Number(b.totalJam.toFixed(2));
    });
    return map;
  };
})();