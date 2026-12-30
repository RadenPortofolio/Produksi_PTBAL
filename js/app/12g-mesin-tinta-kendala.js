'use strict';

// ============================================================
// 12G. ATURAN MESIN (TINTA & STATUS), TIPE HOT CUT,
//      LAPORAN KENDALA, DAN DOUBLE CONFIRM OPERATOR
//      Semua layar (Papan, HP, Antrean, Jadwal) memakai aturan di sini.
// ============================================================

(function initMesinTintaKendala() {
  const PP = (window.PP = window.PP || {});
  const E = s => PP.safeEsc(s);

  // ---- PARAMETER MUDAH DIUBAH ----
  PP.TINTA_AREAS = ['Flexo', 'Screen Print'];       // area yang memakai tinta
  PP.TEKS_LAPORAN_TERKIRIM = 'Laporan Terkirim. Segera informasikan masalah ini ke PPIC terkait. Terima kasih.';
  PP.TEKS_DOUBLE_CONFIRM = 'Apakah kualitas dan kuantitas produk sudah sesuai? Pastikan sebelum proses dilanjutkan.';
  PP.ALASAN_KENDALA_JO = ['Material Kurang', 'Atasan memberikan arahan'];
  PP.LANJUT_HANYA_PPIC = true;                      // false = TL boleh melanjutkan sendiri JO yang berhenti
  PP.STATUS_MESIN = {
    AKTIF:     { label: 'Aktif',                          dot: 'kosong' },
    STANDBY:   { label: 'Nonaktif · Standby',             dot: 'standby' },
    PERBAIKAN: { label: 'Nonaktif · Dalam perbaikan',     dot: 'berhenti' },
    KENDALA:   { label: 'Kendala dilaporkan, tunggu PPIC', dot: 'berhenti' }
  };

  const akses = () => window.PTBAL_ACCESS ? window.PTBAL_ACCESS.getAccess() : { isMaster: true };

  // ------------------------------------------------------------
  // 1. NAMA MESIN: papan memakai "Flexo" + "Mesin 3", database "Flexo 3"
  // ------------------------------------------------------------
  const AWALAN_ID = { 'Flexo': 'Flexo', 'Screen Print': 'Screen', 'Ultra Sonic': 'Ultra Sonic' };
  PP.areaDb = area => area === 'Screen Print' ? 'Screen' : area;

  PP.mesinId = function mesinId(area, machine) {
    const n = String(machine || '').match(/(\d+)\s*$/);
    return (AWALAN_ID[area] && n) ? `${AWALAN_ID[area]} ${Number(n[1])}` : String(machine || '');
  };

  // Samakan semua cara penulisan lama ("Flexo - Mesin 3", "Flexo 3") jadi satu id
  PP.idMesinJo = function idMesinJo(jo) {
    const raw = String(jo.mesin || '').trim();
    const m = raw.match(/^(flexo|screen(?:\s*print)?|ultra\s*sonic)\b.*?(\d+)\s*$/i);
    if (!m) return raw;
    const k = m[1].toLowerCase();
    return `${k.startsWith('flexo') ? 'Flexo' : k.startsWith('screen') ? 'Screen' : 'Ultra Sonic'} ${Number(m[2])}`;
  };

  // Semua mesin: dari papan + mesin lain yang hanya ada di database (mis. DTF 1)
  PP.daftarMesin = function daftarMesin() {
    const out = [], ada = new Set();
    const tambah = (id, area) => {
      if (!id || id.startsWith('00') || ada.has(id.toLowerCase())) return;
      ada.add(id.toLowerCase());
      const r = (state.machines || []).find(m => String(m.id).toLowerCase() === id.toLowerCase()) || {};
      out.push({ ...PP.infoMesin(id), area, capShift: r.capShift || 30000, stdOp: r.stdOp || 1, hadirOp: r.hadirOp ?? 1 });
    };
    PP.AREAS.forEach(a => a.machines.forEach(m => tambah(PP.mesinId(a.id, m), a.id)));
    (state.machines || []).forEach(m => tambah(String(m.id), m.area === 'Screen' ? 'Screen Print' : m.area));
    return out;
  };

  PP.locDariId = function locDariId(id) {
    for (const a of (PP.AREAS_LENGKAP || PP.AREAS)) {
      const machine = a.machines.find(m => PP.mesinId(a.id, m).toLowerCase() === String(id || '').toLowerCase());
      if (machine) return { area: a.id, machine };
    }
    return null;
  };

  const barisMesin = id => (state.machines || []).find(m => String(m.id).toLowerCase() === String(id || '').toLowerCase());

  // Mesin yang belum punya baris di database dianggap Aktif, tinta belum diatur
  PP.infoMesin = function infoMesin(id) {
    const r = barisMesin(id) || {};
    const status = PP.STATUS_MESIN[r.status] ? r.status : 'AKTIF';
    return {
      id, status, aktif: status === 'AKTIF', label: PP.STATUS_MESIN[status].label,
      tinta: PP.normTinta(r.tinta), kendala: r.kendala || '', kendalaOleh: r.kendalaOleh || '', kendalaWaktu: r.kendalaWaktu || ''
    };
  };

  PP.ubahMesin = function ubahMesin(id, patch) {
    let r = barisMesin(id);
    if (!r) {
      const loc = PP.locDariId(id);
      const area = loc ? PP.areaDb(loc.area) : 'Lainnya';
      const contoh = (state.machines || []).find(m => m.area === area);
      r = { id, area, capShift: contoh ? contoh.capShift : 30000, stdOp: contoh ? contoh.stdOp : 1, hadirOp: contoh ? contoh.stdOp : 1 };
      state.machines.push(r);
    }
    Object.assign(r, patch);
  };

  // ------------------------------------------------------------
  // 2. TINTA (OTOMATIS DARI NAMA ITEM + OVERRIDE MANUAL)
  // ------------------------------------------------------------
  // Daftar kata kunci mudah ditambah/ubah sesuai penamaan item PT BAL
  PP.KATA_TINTA_HITAM = ['hitam', 'black', 'blk'];
  PP.KATA_TINTA_PUTIH = ['putih', 'white', 'wht'];

  const polaKata = daftar => new RegExp(`(?:^|[^a-z])(${daftar.join('|')})(?:$|[^a-z])`, 'i');

  PP.normTinta = function normTinta(v) {
    const s = String(v || '').replace(/\s+/g, ' ').trim();
    if (!s || s === '-') return '';
    if (/^(hitam|black|blk|k)$/i.test(s)) return 'Hitam';
    if (/^(putih|white|wht|w)$/i.test(s)) return 'Putih';
    return s.toLowerCase().replace(/(^|\s)\S/g, c => c.toUpperCase());
  };

  // Deteksi otomatis Hitam / Putih dari item_name (atau objek JO)
  // Jika tidak ditemukan atau ambigu, kembalikan '' (masuk daftar Tidak Ada Tinta)
  PP.deteksiTintaDariItem = function deteksiTintaDariItem(sumber) {
    const teks = typeof sumber === 'string'
      ? sumber
      : [
          sumber && sumber.item_name,
          ...(Array.isArray(sumber && sumber.items) ? sumber.items.map(it => it && it.name) : [])
        ].filter(Boolean).join(' ');

    if (!teks.trim()) return '';

    const kHitam = PP.KATA_TINTA_HITAM.join('|');
    const kPutih = PP.KATA_TINTA_PUTIH.join('|');

    // 1. Cek frasa eksplisit lebih dulu (mis. "PRINT BLACK", "BLACK ON WHITE")
    if (
      new RegExp(`(?:print|tinta|ink|cetak)\\s*[:\\-]?\\s*(${kHitam})(?:$|[^a-z])`, 'i').test(teks) ||
      new RegExp(`(?:^|[^a-z])(${kHitam})\\s+on\\s+(${kPutih})(?:$|[^a-z])`, 'i').test(teks)
    ) return 'Hitam';

    if (
      new RegExp(`(?:print|tinta|ink|cetak)\\s*[:\\-]?\\s*(${kPutih})(?:$|[^a-z])`, 'i').test(teks) ||
      new RegExp(`(?:^|[^a-z])(${kPutih})\\s+on\\s+(${kHitam})(?:$|[^a-z])`, 'i').test(teks)
    ) return 'Putih';

    // 2. Cek kata kunci umum di nama item
    const adaHitam = polaKata(PP.KATA_TINTA_HITAM).test(teks);
    const adaPutih = polaKata(PP.KATA_TINTA_PUTIH).test(teks);

    if (adaHitam && !adaPutih) return 'Hitam';
    if (adaPutih && !adaHitam) return 'Putih';
    return '';
  };

  // Sumber utama warna tinta JO:
  // - '-' berarti sengaja dikosongkan PPIC (Tidak ada tinta)
  // - Jika sudah pernah diisi manual, pakai nilai manual
  // - Jika kosong, otomatis deteksi dari item_name
  PP.tintaJo = function tintaJo(jo) {
    if (!jo || !PP.pakaiTinta(jo)) return '';
    if (String(jo.tinta || '').trim() === '-') return '';
    const tersimpan = PP.normTinta(jo.tinta);
    if (tersimpan) return tersimpan;
    return PP.deteksiTintaDariItem(jo);
  };

  PP.kategoriTinta = t => {
    const n = PP.normTinta(t);
    return !n ? 'BELUM' : n === 'Hitam' ? 'HITAM' : n === 'Putih' ? 'PUTIH' : 'LAIN';
  };

  PP.tintaBadge = t => {
    const n = PP.normTinta(t);
    return n
      ? `<span class="tn-badge tn-${PP.kategoriTinta(n)}">${E(n)}</span>`
      : `<span class="tn-badge tn-BELUM">Tidak ada tinta</span>`;
  };

  // "Warna Lain" tanpa nama cocok dengan semua warna selain hitam & putih
  PP.tintaCocok = function tintaCocok(a, b) {
    const x = PP.normTinta(a), y = PP.normTinta(b);
    if (!x || !y) return false;
    return x === y || (PP.kategoriTinta(x) === 'LAIN' && PP.kategoriTinta(y) === 'LAIN' && (x === 'Warna Lain' || y === 'Warna Lain'));
  };

  // Area cetak dibaca dari tahap Produksi di rute JO, supaya "FLEXO >> ULTRA SONIC"
  // tidak ikut terbaca sebagai JO Ultra Sonic.
  PP.areaDariTahap = function areaDariTahap(jo) {
    const st = (Array.isArray(jo.steps) ? jo.steps : []).find(s => s.divisi === 'Produksi');
    if (!st) return null;
    if (st.area_manual) return st.area_manual;
    const d = String(st.detail || '');
    if (/WOVEN|TENUN/i.test(d)) return 'Woven';
    if (/FLEXO/i.test(d)) return 'Flexo';
    if (/SCREEN|SABLON/i.test(d)) return 'Screen Print';
    return null;
  };

  PP.pakaiTinta = jo => !/dtf/i.test(`${jo.area || ''} ${jo.mesin || ''}`) && PP.TINTA_AREAS.includes(PP.detectArea(jo));

  // Boleh tidaknya JO masuk ke satu mesin. Kosong = boleh.
  PP.alasanTidakCocok = function alasanTidakCocok(jo, area, machine) {
    const info = PP.infoMesin(PP.mesinId(area, machine));
    if (!info.aktif) return `${info.id} sedang ${info.label}`;
    const tj = PP.tintaJo(jo);
    if (PP.TINTA_AREAS.includes(area) && tj && info.tinta && !PP.tintaCocok(tj, info.tinta)) {
      return `tinta JO ${tj}, sedangkan ${info.id} memakai tinta ${info.tinta}`;
    }
    return '';
  };

  // Satu pintu untuk memindahkan JO ke mesin. Mengembalikan alasan bila ditolak.
  PP.pindahMesin = function pindahMesin(jo, area, machine) {
    const alasan = PP.alasanTidakCocok(jo, area, machine);
    if (alasan) return alasan;
    const steps = Array.isArray(jo.steps) ? jo.steps : [];
    const cur = steps[PP.getCurStepIdx(jo)];
    const st = (cur && cur.divisi === 'Finishing') ? cur : steps.find(s => s.divisi === 'Finishing');
    if (area === 'Hot Cut & Fold' && !st) return 'JO ini tidak melewati tahap Finishing';
    if (st && (area === 'Hot Cut & Fold' || area === 'Ultra Sonic')) {
      st.mesin_fin = `${area} - ${machine}`;
      return '';
    }
    const prod = steps.find(s => s.divisi === 'Produksi');
    if (prod && PP.areaDariTahap(jo) !== area) prod.area_manual = area;
    jo.area = PP.areaDb(area);
    jo.mesin = PP.mesinId(area, machine);
    jo.belum_ada_mesin = false;
    return '';
  };

  // ------------------------------------------------------------
  // 3. HOT CUT & FOLD: 4 TIPE MESIN, DIBACA DARI RUTE JO
  // ------------------------------------------------------------
  const tahapFin = jo => (Array.isArray(jo.steps) ? jo.steps : []).find(s => s.divisi === 'Finishing');

  const locManual = st => {
    const v = String((st && st.mesin_fin) || '');
    const i = v.indexOf(' - ');
    return i > 0 ? { area: v.slice(0, i), machine: v.slice(i + 3) } : null;
  };

  PP.tipeFinishing = function tipeFinishing(jo) {
    const st = tahapFin(jo);
    if (!st) return [];
    const man = locManual(st);
    if (man) return man.area === 'Hot Cut & Fold' ? [man.machine] : [];
    const d = `${st.detail || ''} ${/fold/i.test(jo.mesin || '') ? jo.mesin : ''}`;
    const t = [];
    if (/HOT\s*CUT|HEAT\s*CUT|\bCUT\b|POTONG/i.test(d)) t.push('Hot cut');
    if (/END\s*FOLD|\bEND\b/i.test(d)) t.push('End fold');
    if (/CENT(RE|ER)/i.test(d)) t.push('Centre fold');
    if (/MIT(RE|ER)/i.test(d)) t.push('Mitre fold');
    if (t.length) return t;
    if (/SONIC/i.test(d)) return [];                    // hanya lewat Ultra Sonic
    return [/FOLD/i.test(d) ? 'End fold' : 'Hot cut'];
  };

  PP.locFinishing = function locFinishing(jo) {
    const man = locManual(tahapFin(jo));
    if (man && PP.locDariId(PP.mesinId(man.area, man.machine))) return man;
    const t = PP.tipeFinishing(jo);
    if (!t.length) return { area: 'Ultra Sonic', machine: 'Mesin 1' };
    return { area: 'Hot Cut & Fold', machine: t.find(x => x !== 'Hot cut') || t[0] };
  };

  PP.qtySo = jo => Number(jo.qty_so) || Number(jo.qty_produksi) || 0;

  // Jumlah label (Qty SO) per tipe mesin. JO yang melewati dua tipe dihitung di keduanya.
  PP.pcsHotCut = function pcsHotCut(jos) {
    const out = {};
    ['Hot cut', 'End fold', 'Centre fold', 'Mitre fold'].forEach(k => { out[k] = { kini: 0, nanti: 0 }; });
    jos.forEach(jo => {
      const st = tahapFin(jo);
      if (!st || st.status === 'SELESAI' || jo.terkirim) return;
      const kini = jo.steps[PP.getCurStepIdx(jo)] === st;
      PP.tipeFinishing(jo).forEach(t => { if (out[t]) out[t][kini ? 'kini' : 'nanti'] += PP.qtySo(jo); });
    });
    return out;
  };

  // ------------------------------------------------------------
  // 4. MESIN HARUS AKTIF SEBELUM JO DIMULAI / DILANJUTKAN
  // ------------------------------------------------------------
  PP.idMesinSaatIni = function idMesinSaatIni(jo) {
    const cur = (jo.steps || [])[PP.getCurStepIdx(jo)];
    if (!cur) return '';
    if (cur.divisi === 'Produksi') return PP.idMesinJo(jo);
    if (cur.divisi === 'Finishing') { const l = PP.locFinishing(jo); return PP.mesinId(l.area, l.machine); }
    return '';
  };

  PP.mesinSiapDipakai = function mesinSiapDipakai(jo) {
    const id = PP.idMesinSaatIni(jo);
    if (!id || id.startsWith('00')) return true;
    const info = PP.infoMesin(id);
    if (info.aktif) return true;
    showToast(`${id}: ${info.label}. Tunggu PPIC mengaktifkan mesin, atau minta JO dipindah.`);
    return false;
  };

  // ------------------------------------------------------------
  // 5. KOTAK DIALOG DI ATAS MODAL (isian di modal bawah tidak hilang)
  // ------------------------------------------------------------
  function tutupDialog() {
    const d = document.getElementById('ppDialog');
    if (d) d.remove();
    document.removeEventListener('keydown', escDialog, true);
  }
  function escDialog(e) {
    if (e.key === 'Escape') { e.stopPropagation(); tutupDialog(); }
  }
  PP.bukaDialog = function bukaDialog(html) {
    tutupDialog();
    const d = document.createElement('div');
    d.id = 'ppDialog';
    d.className = 'pp-dialog';
    d.setAttribute('role', 'dialog');
    d.setAttribute('aria-modal', 'true');
    d.innerHTML = `<div class="pp-dialog-box">${html}</div>`;
    document.body.appendChild(d);
    document.addEventListener('keydown', escDialog, true);
    return d;
  };
  PP.tutupDialog = tutupDialog;

  PP.dialogLaporanTerkirim = function dialogLaporanTerkirim() {
    const d = PP.bukaDialog(`
      <div class="pp-dialog-ico is-ok" aria-hidden="true">✓</div>
      <div class="pp-dialog-msg">${E(PP.TEKS_LAPORAN_TERKIRIM)}</div>
      <button type="button" class="pp-dialog-btn is-main" data-ok>OK</button>`);
    d.querySelector('[data-ok]').onclick = tutupDialog;
    d.querySelector('[data-ok]').focus();
  };

  // Double confirm sebelum data hasil kerja dikirim
  PP.konfirmasiKualitas = function konfirmasiKualitas(jo, baik, rej, onYa) {
    if (baik + rej <= 0) { showToast('Isi dulu jumlah hasil baik atau reject.'); return; }
    const target = Number(jo.qty_produksi) || 0;
    const beda = baik + rej - target;
    const d = PP.bukaDialog(`
      <div class="pp-dialog-ico is-warn" aria-hidden="true">!</div>
      <div class="pp-dialog-msg">${E(PP.TEKS_DOUBLE_CONFIRM)}</div>
      <div class="pp-dialog-data pp-tnum">
        <div class="is-full"><span>JO</span><strong>${E(jo.job_order_no)}</strong></div>
        <div><span>Target</span><strong>${PP.safeNum(target)}</strong></div>
        <div><span>Hasil baik</span><strong>${PP.safeNum(baik)}</strong></div>
        <div><span>Reject</span><strong>${PP.safeNum(rej)}</strong></div>
      </div>
      ${target && beda ? `<div class="pp-dialog-note">Total ${beda < 0 ? 'kurang' : 'lebih'} ${PP.safeNum(Math.abs(beda))} pcs dari target.</div>` : ''}
      <div class="pp-dialog-btns">
        <button type="button" class="pp-dialog-btn" data-no>Cek Lagi</button>
        <button type="button" class="pp-dialog-btn is-main" data-ok>YA</button>
      </div>`);
    d.querySelector('[data-no]').onclick = tutupDialog;
    d.querySelector('[data-ok]').onclick = () => { tutupDialog(); onYa(); };
  };

  // ------------------------------------------------------------
  // 6. LAPORAN KENDALA
  // ------------------------------------------------------------
  const selesaiLapor = () => { closeModal(); saveState(); render(); PP.dialogLaporanTerkirim(); };

  const hentikanStep = (st, alasan, idMesin) => {
    st.status = 'BERHENTI';
    st.stop_reason = st.stopReason = alasan;
    st.stop_mesin = idMesin || '';
  };

  // Aturan BAL: JO yang tertahan hanya boleh dilanjutkan PPIC / Master
  PP.bolehLanjut = function bolehLanjut() {
    const a = akses();
    return !PP.LANJUT_HANYA_PPIC || !!(a.isMaster || a.isPpicAdmin || a.isPpicMaterial);
  };
  PP.lanjutkanStep = st => { st.status = 'DIKERJAKAN'; st.stop_reason = st.stopReason = st.stop_mesin = ''; };
  PP.joBerhentiKarenaMesin = id => (state.jos || []).filter(j => {
    const st = (j.steps || [])[PP.getCurStepIdx(j)];
    return !j.terkirim && st && st.status === 'BERHENTI' && st.stop_mesin === id && PP.idMesinSaatIni(j) === id;
  });

  PP.laporKendalaJo = function laporKendalaJo(jo, st, divisi) {
    const d = PP.bukaDialog(`
      <h2 class="pp-dialog-title">Detail untuk hentikan (kendala) JO</h2>
      <div class="pp-dialog-sub pp-tnum">${E(jo.flight_no || '-')} · ${E(jo.job_order_no)}</div>
      <label class="pp-dialog-lbl" for="ppKjAlasan">Alasan</label>
      <select id="ppKjAlasan" class="pp-dialog-inp">
        <option value="">Pilih alasan...</option>
        ${PP.ALASAN_KENDALA_JO.map(a => `<option>${E(a)}</option>`).join('')}
        <option value="LAIN">Lainnya (isi alasan)</option>
      </select>
      <div id="ppKjLainBox" hidden>
        <label class="pp-dialog-lbl" for="ppKjLain">Isi alasan</label>
        <textarea id="ppKjLain" class="pp-dialog-inp" rows="3"></textarea>
      </div>
      <div class="pp-dialog-err" id="ppKjErr" role="alert"></div>
      <div class="pp-dialog-btns">
        <button type="button" class="pp-dialog-btn" data-no>Batal</button>
        <button type="button" class="pp-dialog-btn is-main" data-ok>Kirim Laporan</button>
      </div>`);
    const sel = d.querySelector('#ppKjAlasan'), box = d.querySelector('#ppKjLainBox'), lain = d.querySelector('#ppKjLain');
    sel.onchange = () => { box.hidden = sel.value !== 'LAIN'; if (!box.hidden) lain.focus(); };
    d.querySelector('[data-no]').onclick = tutupDialog;
    d.querySelector('[data-ok]').onclick = () => {
      const alasan = sel.value === 'LAIN' ? lain.value.trim() : sel.value;
      if (!alasan) { d.querySelector('#ppKjErr').textContent = sel.value === 'LAIN' ? 'Alasan wajib diisi.' : 'Pilih alasan dulu.'; return; }
      tutupDialog();
      if (st.status !== 'DIKERJAKAN') { showToast('Status JO sudah berubah dari perangkat lain. Cek lagi.'); render(); return; }
      hentikanStep(st, alasan);
      addLog('BERHENTI (KENDALA JO)', jo.job_order_no, `${st.label || st.divisi}: ${alasan}`, divisi);
      selesaiLapor();
    };
  };

  PP.bolehLaporMesin = function bolehLaporMesin(area) {
    const a = akses();
    if (a.isMaster || a.isPpicMaterial) return true;
    if (a.isTlProd) return area !== 'Hot Cut & Fold' && (!a.prodArea || a.prodArea === 'ALL' || a.prodArea === area);
    return !!a.isTlFin && (area === 'Hot Cut & Fold' || area === 'Ultra Sonic');
  };

  // JO yang sedang jalan di satu mesin
  PP.joJalanDi = id => (state.jos || []).filter(j => !j.terkirim && PP.isRunningJo(j) && PP.idMesinSaatIni(j) === id);

  PP.laporKendalaMesin = function laporKendalaMesin(id, divisi) {
    if (PP.skemaSiap && !PP.skemaSiap()) { showToast('Laporan mesin belum bisa dikirim: database belum diperbarui. Hubungi tim IT.'); return; }
    const jalan = PP.joJalanDi(id);
    const d = PP.bukaDialog(`
      <h2 class="pp-dialog-title">Detail untuk hentikan (kendala) MESIN</h2>
      <div class="pp-dialog-sub"><strong>${E(id)}</strong>${jalan.length ? ` · JO yang ikut berhenti: ${E(jalan.map(j => j.job_order_no).join(', '))}` : ' · tidak ada JO yang sedang jalan'}</div>
      <label class="pp-dialog-lbl" for="ppKmDetail">Detail kendala mesin</label>
      <textarea id="ppKmDetail" class="pp-dialog-inp" rows="4" placeholder="Contoh: roll penarik macet, muncul bunyi keras"></textarea>
      <div class="pp-dialog-err" id="ppKmErr" role="alert"></div>
      <div class="pp-dialog-btns">
        <button type="button" class="pp-dialog-btn" data-no>Batal</button>
        <button type="button" class="pp-dialog-btn is-main" data-ok>Kirim Laporan</button>
      </div>`);
    d.querySelector('#ppKmDetail').focus();
    d.querySelector('[data-no]').onclick = tutupDialog;
    d.querySelector('[data-ok]').onclick = () => {
      const detail = d.querySelector('#ppKmDetail').value.trim();
      if (!detail) { d.querySelector('#ppKmErr').textContent = 'Detail kendala wajib diisi.'; return; }
      tutupDialog();
      const oleh = (state.userProfile && state.userProfile.full_name) || state.role;
      PP.ubahMesin(id, { status: 'KENDALA', kendala: detail, kendalaOleh: oleh, kendalaWaktu: `${PP.safeDate(TODAY_ISO)} ${nowTime()}` });
      const kena = PP.joJalanDi(id);
      kena.forEach(j => hentikanStep(j.steps[PP.getCurStepIdx(j)], `Kendala mesin ${id}: ${detail}`, id));
      addLog('BERHENTI (KENDALA MESIN)', kena[0] ? kena[0].job_order_no : '-', `${id}: ${detail}`, divisi);
      kena.slice(1).forEach(j => addLog('BERHENTI (KENDALA MESIN)', j.job_order_no, `${id}: ${detail}`, divisi));
      selesaiLapor();
    };
  };

  // Dipakai Pengaturan Mesin saat PPIC menonaktifkan mesin yang masih jalan
  PP.hentikanJoDiMesin = function hentikanJoDiMesin(id, alasan) {
    PP.joJalanDi(id).forEach(j => {
      hentikanStep(j.steps[PP.getCurStepIdx(j)], alasan, id);
      addLog('BERHENTI (MESIN NONAKTIF)', j.job_order_no, `${id}: ${alasan}`);
    });
  };
})();
