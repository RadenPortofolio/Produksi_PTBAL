'use strict';

// ============================================================
// 12A. KONFIGURASI AREA/MESIN & MESIN RUMUS DURASI EXCEL
// ============================================================

(function initRumusDurasi() {
  const PP = (window.PP = window.PP || {});

  // ---- PARAMETER UTAMA (MUDAH DIUBAH DI SINI) ----
  PP.MAX_CARDS_PER_COL = 5;           // Maksimal kartu JO per kolom di Papan
  PP.MAX_MACHINES_PER_COL = 6;        // Maksimal kotak mesin per area sebelum "Lihat lainnya"
  PP.MAX_QUEUE_ROWS = 10;             // Maksimal baris antrean di Detail Mesin
  PP.MAX_LIST_ROWS_GLOBAL = 10;       // Maksimal baris di Laporan, Antrean, Histori, dll.
  PP.UNDO_SECONDS = 5;                // Durasi timer Batalkan (detik)
  const FORMULA_KEY = 'ptbal_rumus_durasi';

  // Daftar Area & Mesin (urut sesuai alur kolom 2–5)
  PP.AREAS = [
    { no: 2, id: 'Ultra Sonic',    cols: 1, machines: ['Mesin 1', 'Mesin 2'] },
    { no: 3, id: 'Flexo',          cols: 2, machines: ['Mesin 1','Mesin 2','Mesin 3','Mesin 4','Mesin 5','Mesin 6','Mesin 7','Mesin 8','Mesin 9','Mesin 10'] },
    { no: 4, id: 'Screen Print',   cols: 2, machines: ['Mesin 1','Mesin 2','Mesin 3','Mesin 4','Mesin 5','Mesin 6'] },
    { no: 5, id: 'Hot Cut & Fold', cols: 1, machines: ['Hot cut', 'End fold', 'Centre fold', 'Mitre fold'] }
  ];

  PP.SHIFTS = {
    1: { label: 'Shift 1', start: 7,  rentang: '07.00–13.00' },
    2: { label: 'Shift 2', start: 13, rentang: '13.00–19.00' },
    3: { label: 'Shift 3', start: 19, rentang: '19.00–01.00' }
  };

  // Parameter standar awal rumus Excel
  PP.DEFAULT_CONFIG = {
    kapasitasJam: 6,
    shiftAktif: 1,
    defaultPanjangMm: 75,
    autoSizeFromItems: true,
    areas: {
      'Screen Print': {
        jalur: 4,
        speedMPerMenit: 2.5,
        settingPerJalurDetik: 112.5,
        gantiSizeDetik: 130,
        totalSizeDefault: 3,
        modeGantiSize: 'SCREEN'
      },
      'Flexo': {
        jalur: 1,
        speedMPerMenit: 17,
        settingPerJalurDetik: 150,
        gantiSizeDetik: 54,
        totalSizeDefault: 1,
        modeGantiSize: 'FLEXO'
      },
      'Ultra Sonic': {
        jalur: 1,
        speedMPerMenit: 12,
        settingPerJalurDetik: 180,
        gantiSizeDetik: 60,
        totalSizeDefault: 1,
        modeGantiSize: 'FLEXO'
      },
      'Hot Cut & Fold': {
        jalur: 1,
        speedMPerMenit: 10,
        settingPerJalurDetik: 120,
        gantiSizeDetik: 60,
        totalSizeDefault: 1,
        modeGantiSize: 'FLEXO'
      }
    }
  };

  const escHtml = s => (typeof esc === 'function') ? esc(s) : String(s ?? '');

  PP.loadConfig = function loadConfig() {
    try {
      const raw = localStorage.getItem(FORMULA_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          ...PP.DEFAULT_CONFIG,
          ...parsed,
          areas: { ...PP.DEFAULT_CONFIG.areas, ...(parsed.areas || {}) }
        };
      }
    } catch (e) {
      console.warn('[Rumus] Gagal membaca konfigurasi:', e);
    }
    return JSON.parse(JSON.stringify(PP.DEFAULT_CONFIG));
  };

  PP.saveConfig = function saveConfig(cfg) {
    try {
      localStorage.setItem(FORMULA_KEY, JSON.stringify(cfg));
    } catch (e) {
      console.warn('[Rumus] Gagal menyimpan konfigurasi:', e);
    }
  };

  PP.config = PP.loadConfig();

  PP.parsePanjangDariTeks = function parsePanjangDariTeks(teks) {
    if (!teks) return null;
    const m = String(teks).match(/(\d+(?:[.,]\d+)?)\s*[xX×]\s*(\d+(?:[.,]\d+)?)/);
    if (!m) return null;
    const panjang = parseFloat(m[2].replace(',', '.'));
    if (!Number.isFinite(panjang) || panjang <= 0) return null;
    return { panjangMm: panjang, specTeks: `${m[1]} X ${m[2]}` };
  };

  PP.ekstrakPanjangMm = function ekstrakPanjangMm(jo) {
    const sumberUrut = [jo.size_spec, jo.spec_size, jo.spec_width_length, jo.ukuran, jo.item_name];
    for (const s of sumberUrut) {
      const hasil = PP.parsePanjangDariTeks(s);
      if (hasil) return { ...hasil, isPerkiraan: false };
    }
    const defMm = PP.config.defaultPanjangMm || 75;
    return { panjangMm: defMm, specTeks: `~${defMm}mm`, isPerkiraan: true };
  };

  PP.detectArea = function detectArea(jo) {
    const routeUtama = String(jo.spec_route || '').split('>>')[0] || '';
    const teks = `${routeUtama} ${jo.area || ''} ${jo.mesin || ''} ${jo.spec_route || ''}`.toLowerCase();
    if (teks.includes('sonic') || teks.includes('ultrasonic')) return 'Ultra Sonic';
    if (teks.includes('screen') || teks.includes('sablon')) return 'Screen Print';
    if (teks.includes('flexo')) return 'Flexo';
    if (teks.includes('hot') || teks.includes('fold') || teks.includes('finish')) return 'Hot Cut & Fold';
    return 'Flexo';
  };

  PP.hitungDurasiJo = function hitungDurasiJo(jo, overrideArea) {
    const area = overrideArea || PP.detectArea(jo);
    const cfg = PP.config.areas[area] || PP.config.areas['Flexo'];
    const qtyTotal = Number(jo.qty_produksi || jo.qty || 0);
    const jalur = Math.max(1, Number(cfg.jalur) || 1);
    const speedMmDetik = ((Number(cfg.speedMPerMenit) || 1) * 1000) / 60;
    const fallbackSpec = PP.ekstrakPanjangMm(jo);

    if (qtyTotal <= 0) {
      return {
        area, jalur,
        panjangMm: fallbackSpec.panjangMm,
        specTeks: jo.size_spec || fallbackSpec.specTeks,
        isPerkiraan: fallbackSpec.isPerkiraan,
        menit: 0, jam: 0, labelSingkat: '0 mnt'
      };
    }

    const items = Array.isArray(jo.items) ? jo.items : [];
    const sumItemsQty = items.reduce((acc, it) => acc + (Number(it.qty) || 0), 0);
    const pakaiRincianItem = items.length > 0 && sumItemsQty > 0 && Math.abs(sumItemsQty - qtyTotal) <= 1;

    let cetakDetik = 0;
    let adaPerkiraan = false;

    if (pakaiRincianItem) {
      for (const it of items) {
        const qItem = Number(it.qty) || 0;
        if (qItem <= 0) continue;
        const parsed = PP.parsePanjangDariTeks(it.size) || (!fallbackSpec.isPerkiraan ? fallbackSpec : null);
        const pMm = parsed ? parsed.panjangMm : (PP.config.defaultPanjangMm || 75);
        if (!parsed) adaPerkiraan = true;
        cetakDetik += (qItem * pMm) / jalur / speedMmDetik;
      }
    } else {
      adaPerkiraan = fallbackSpec.isPerkiraan;
      cetakDetik = (qtyTotal * fallbackSpec.panjangMm) / jalur / speedMmDetik;
    }

    let totalSize = Number(jo.total_size_kebawah || cfg.totalSizeDefault) || 1;
    if (cfg.modeGantiSize === 'SCREEN' && PP.config.autoSizeFromItems && items.length > 1 && !jo.total_size_kebawah) {
      totalSize = items.length;
    }
    totalSize = Math.max(1, totalSize);

    const settingAwalDetik = (Number(cfg.settingPerJalurDetik) || 0) * jalur;
    const gantiSizeDetik = cfg.modeGantiSize === 'SCREEN'
      ? (Number(cfg.gantiSizeDetik) || 0) * Math.max(0, totalSize - 1)
      : (Number(cfg.gantiSizeDetik) || 0) * totalSize * jalur;

    const totalMenit = (cetakDetik + settingAwalDetik + gantiSizeDetik) / 60;
    const totalJam = totalMenit / 60;

    const menitBulat = Math.round(totalMenit);
    const jamStr = (Math.round(totalJam * 10) / 10).toLocaleString('id-ID', { maximumFractionDigits: 1 });
    const labelSingkat = totalMenit >= 60
      ? `${jamStr} jam (${menitBulat} mnt)`
      : `${menitBulat} mnt (${jamStr} jam)`;

    return {
      area, jalur, totalSize,
      panjangMm: fallbackSpec.panjangMm,
      specTeks: jo.size_spec || fallbackSpec.specTeks,
      isPerkiraan: adaPerkiraan,
      menit: Number(totalMenit.toFixed(1)),
      jam: Number(totalJam.toFixed(2)),
      labelSingkat: adaPerkiraan ? `~${labelSingkat}` : labelSingkat
    };
  };

  PP.openFormulaSettingsModal = function openFormulaSettingsModal(onSaved) {
    if (typeof openModal !== 'function') return;
    const areasList = Object.keys(PP.config.areas);

    const rowsHtml = areasList.map(name => {
      const a = PP.config.areas[name];
      const keyId = name.replace(/[^a-z0-9]/gi, '_');
      const speedMm = ((a.speedMPerMenit * 1000) / 60).toFixed(2);
      return `
        <tr>
          <td><strong>${escHtml(name)}</strong></td>
          <td><input type="number" min="1" max="10" step="1" class="pp-input pp-tnum" id="pp_jalur_${keyId}" value="${a.jalur}" style="width:64px;text-align:center"></td>
          <td>
            <input type="number" min="0.5" max="100" step="0.5" class="pp-input pp-tnum" id="pp_speed_${keyId}" value="${a.speedMPerMenit}" style="width:74px;text-align:center">
            <div style="font-size:10.5px;color:var(--bal-muted,#6E5D64)">${speedMm} mm/dtk</div>
          </td>
          <td>
            <input type="number" min="0" max="1000" step="0.5" class="pp-input pp-tnum" id="pp_set_${keyId}" value="${a.settingPerJalurDetik}" style="width:76px;text-align:center">
            <div style="font-size:10.5px;color:var(--bal-muted,#6E5D64)">× jalur</div>
          </td>
          <td><input type="number" min="1" max="20" step="1" class="pp-input pp-tnum" id="pp_size_${keyId}" value="${a.totalSizeDefault}" style="width:60px;text-align:center"></td>
        </tr>`;
    }).join('');

    openModal(`
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px">
        <h2 class="modal-title" style="margin:0">Ubah Parameter Rumus Durasi (Excel)</h2>
        <button class="btn btn-sm" type="button" id="ppCloseRumus">Tutup</button>
      </div>
      <p style="font-size:12.5px;color:var(--bal-muted,#6E5D64);margin-bottom:12px">
        Ubah <b>Jalur</b> (misalnya Screen Print <b>4 → 3</b>) atau kecepatan mesin di sini.
        Ukuran (<code>size_spec</code>) dan qty per item dibaca otomatis dari impor Excel.
      </p>

      <div style="display:flex;flex-wrap:wrap;gap:12px;margin-bottom:12px;padding:10px 12px;background:var(--bal-surface-2,#FFF8F8);border:1px solid var(--bal-line,#EFE1E3);border-radius:10px">
        <label style="font-size:12.5px;font-weight:600;display:flex;align-items:center;gap:6px">
          Kapasitas Shift:
          <input type="number" min="4" max="12" id="pp_kap" class="pp-input pp-tnum" value="${PP.config.kapasitasJam}" style="width:64px;text-align:center"> jam
        </label>
        <label style="font-size:12.5px;font-weight:600;display:flex;align-items:center;gap:6px">
          Panjang Cadangan (jika Spec kosong):
          <input type="number" min="10" max="500" id="pp_defPanjang" class="pp-input pp-tnum" value="${PP.config.defaultPanjangMm}" style="width:72px;text-align:center"> mm
        </label>
        <label style="font-size:12.5px;font-weight:600;display:flex;align-items:center;gap:6px;width:100%">
          <input type="checkbox" id="pp_autoSize" ${PP.config.autoSizeFromItems ? 'checked' : ''}>
          Screen Print: hitung Total Size otomatis dari jumlah baris item Excel (jika > 1 ukuran)
        </label>
      </div>

      <div class="pp-tbl-wrap">
        <table class="pp-tbl">
          <thead>
            <tr><th>Area Mesin</th><th>Jalur</th><th>Speed (m/mnt)</th><th>Setting/Jalur (dtk)</th><th>Size Default</th></tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>

      <div style="display:flex;justify-content:space-between;gap:8px;margin-top:16px">
        <button type="button" class="btn btn-sm" id="ppResetRumus">Kembalikan Default Excel</button>
        <div style="display:flex;gap:8px">
          <button type="button" class="btn btn-sm" id="ppCancelRumus">Batal</button>
          <button type="button" class="btn btn-sm btn-primary" id="ppSaveRumus">Simpan &amp; Hitung Ulang</button>
        </div>
      </div>
    `);

    document.getElementById('ppCloseRumus').onclick = closeModal;
    document.getElementById('ppCancelRumus').onclick = closeModal;

    document.getElementById('ppResetRumus').onclick = () => {
      PP.config = JSON.parse(JSON.stringify(PP.DEFAULT_CONFIG));
      PP.saveConfig(PP.config);
      closeModal();
      if (typeof showToast === 'function') showToast('Rumus dikembalikan ke standar awal Excel');
      if (typeof onSaved === 'function') onSaved();
    };

    document.getElementById('ppSaveRumus').onclick = () => {
      PP.config.kapasitasJam = Math.max(4, Math.min(12, Number(document.getElementById('pp_kap').value) || 6));
      PP.config.defaultPanjangMm = Math.max(10, Number(document.getElementById('pp_defPanjang').value) || 75);
      PP.config.autoSizeFromItems = !!document.getElementById('pp_autoSize').checked;

      areasList.forEach(name => {
        const keyId = name.replace(/[^a-z0-9]/gi, '_');
        const a = PP.config.areas[name];
        a.jalur = Math.max(1, Number(document.getElementById(`pp_jalur_${keyId}`).value) || 1);
        a.speedMPerMenit = Math.max(0.5, Number(document.getElementById(`pp_speed_${keyId}`).value) || 1);
        a.settingPerJalurDetik = Math.max(0, Number(document.getElementById(`pp_set_${keyId}`).value) || 0);
        a.totalSizeDefault = Math.max(1, Number(document.getElementById(`pp_size_${keyId}`).value) || 1);
      });

      PP.saveConfig(PP.config);
      closeModal();
      if (typeof showToast === 'function') showToast('Parameter rumus diperbarui & durasi dihitung ulang');
      if (typeof onSaved === 'function') onSaved();
    };
  };
})();