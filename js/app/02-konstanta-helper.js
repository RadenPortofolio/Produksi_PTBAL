'use strict';

const STORAGE_KEY = 'ptbal_produksi_v7_prod';
const PREV_STORAGE_KEY = '';
const TODAY_ISO = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });

function addDaysIso(iso, deltaDays) {
  const base = new Date((iso || TODAY_ISO).slice(0, 10) + 'T00:00:00Z');
  if (Number.isNaN(base.getTime())) return TODAY_ISO;
  base.setUTCDate(base.getUTCDate() + deltaDays);
  return base.toISOString().slice(0, 10);
}

const ROLES = [
  { id: 'master',    label: 'Master Account',         divisi: 'Semua',     menus: ['dashboard','papan','input','kelengkapan','antrean','histori','laporan','akun','hp'] },
  { id: 'ppic',      label: 'Admin / TL PPIC',        divisi: 'PPIC',      menus: ['dashboard','papan','input','kelengkapan','antrean','histori','laporan','akun','hp'] },
  { id: 'produksi',  label: 'Tim Produksi (Cetak)',   divisi: 'Produksi',  menus: ['hp','antrean','histori'] },
  { id: 'finishing', label: 'Tim Finishing',          divisi: 'Finishing', menus: ['hp','histori'] },
  { id: 'qc',        label: 'Tim QC',                 divisi: 'QC',        menus: ['hp','histori'] },
  { id: 'gudang',    label: 'Tim Gudang',             divisi: 'Gudang',    menus: ['hp','histori'] },
  { id: 'sales',     label: 'Sales / CS (Baca-Saja)', divisi: 'Sales',     menus: ['dashboard','papan','antrean','histori'] },
  { id: 'tv',        label: 'TV Display (Baca-Saja)', divisi: 'TV',        menus: ['papan'] },
];

// Parameter default saat mesin baru otomatis ditambahkan dari impor Excel
const DEFAULT_WOVEN_CAP = 35000;
const DEFAULT_WOVEN_OP  = 2;

const MACHINES = [
  { id: 'Flexo 1',     area: 'Flexo',  capShift: 48000, stdOp: 4, hadirOp: 4 },
  { id: 'Flexo 2',     area: 'Flexo',  capShift: 48000, stdOp: 4, hadirOp: 3 },
  { id: 'MC.03 Woven', area: 'Woven',  capShift: 35000, stdOp: 2, hadirOp: 2 },
  { id: 'MC.10 Woven', area: 'Woven',  capShift: 35000, stdOp: 2, hadirOp: 2 },
  { id: 'MC.19 Woven', area: 'Woven',  capShift: 35000, stdOp: 2, hadirOp: 2 },
  { id: 'Screen 1',    area: 'Screen', capShift: 25000, stdOp: 3, hadirOp: 3 },
  { id: 'DTF 1',       area: 'DTF',    capShift: 15000, stdOp: 2, hadirOp: 2 },
  { id: '00 (Belum Ada Mesin)', area: 'Lainnya', capShift: 30000, stdOp: 1, hadirOp: 1 },
];

const HOLD_REASONS = [
  'Bahan belum turun dari gudang',
  'Stok bahan kurang / habis',
  'Plat / film belum jadi',
  'Master sampel belum ada',
  'Kualitas bahan bermasalah',
];

const STOP_REASONS = [
  'Mesin rusak / trouble',
  'Bahan habis di tengah proses',
  'Plat / film rusak',
  'Tunggu keputusan atasan / QC',
];

const fmtNum = (n) => new Intl.NumberFormat('id-ID').format(Math.round(Number(n) || 0));
const fmtDate = (iso) => {
  if (!iso || typeof iso !== 'string') return '-';
  const p = iso.slice(0, 10).split('-');
  return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : iso;
};
const nowTime = () => {
  const d = new Date();
  return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) + ' WIB';
};
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

function daysBetween(isoA, isoB) {
  const a = new Date(isoA + 'T00:00:00');
  const b = new Date(isoB + 'T00:00:00');
  return Math.round((b - a) / 86400000);
}

// Prioritas Desain Baru: P1=Penting+Dekat, P2=Biasa+Dekat, P3=Penting+Jauh, P4=Biasa+Jauh
function calcPriority(jo, thresholdDays = 7) {
  if (jo.manualPriority) return jo.manualPriority;
  const diff = daysBetween(TODAY_ISO, jo.delivery_date || TODAY_ISO);
  const dekat = diff <= thresholdDays;
  if (jo.penting && dekat) return 'P1';
  if (!jo.penting && dekat) return 'P2';
  if (jo.penting && !dekat) return 'P3';
  return 'P4';
}

function isLate(jo) {
  if (jo.terkirim || !jo.delivery_date) return false;
  return daysBetween(TODAY_ISO, jo.delivery_date) < 0;
}

// Menjaga huruf besar/kecil nama mesin dari Excel (mis. "MC.19 Woven", bukan "MC.19 WOVEN")
function resolveMachineName(factoryRaw, defaultMesin) {
  const raw = String(factoryRaw || '').replace(/\s+/g, ' ').trim();
  if (!raw) return defaultMesin;
  if (raw === '00') return '00 (Belum Ada Mesin)';
  const found = MACHINES.find(m => m.id.toLowerCase() === raw.toLowerCase());
  if (found) return found.id;
  if (/^mc\.\d+/i.test(raw)) {
    return raw
      .replace(/^mc\./i, 'MC.')
      .replace(/\bwoven\b/i, 'Woven')
      .replace(/\bflexo\b/i, 'Flexo')
      .replace(/\bscreen\b/i, 'Screen')
      .replace(/\bdtf\b/i, 'DTF');
  }
  return defaultMesin;
}

// Otomatis daftarkan mesin baru ke MACHINES dan state.machines saat impor Excel diterapkan
function ensureMachineExists(machineId, area = 'Lainnya') {
  if (!machineId || String(machineId).startsWith('00')) return false;
  const isWoven = String(area || '').toLowerCase() === 'woven' || /woven/i.test(machineId);
  const newEntry = {
    id: machineId,
    area: isWoven ? 'Woven' : (area || 'Lainnya'),
    capShift: isWoven ? DEFAULT_WOVEN_CAP : 30000,
    stdOp: isWoven ? DEFAULT_WOVEN_OP : 2,
    hadirOp: isWoven ? DEFAULT_WOVEN_OP : 2
  };
  let added = false;
  if (!MACHINES.some(m => m.id.toLowerCase() === machineId.toLowerCase())) {
    MACHINES.push({ ...newEntry });
    added = true;
  }
  if (typeof state !== 'undefined' && Array.isArray(state.machines)) {
    if (!state.machines.some(m => m.id.toLowerCase() === machineId.toLowerCase())) {
      state.machines.push({ ...newEntry });
      added = true;
    }
  }
  return added;
}

// Peta kata kunci tiap langkah Spec. ke divisi aplikasi
const STEP_KEYWORDS = {
  // Cek Produksi lebih dulu agar "SCREEN PRINT" tidak salah masuk Finishing
  Produksi:  /(WOVEN|SCREEN|FLEXO|DTF|CETAK|PRINT|OFFSET|SUBLIM|TENUN|BORDIR)/i,
  Finishing: /(FOLD|\bCUT\b|HOTCUT|HEATCUT|LASER|SLIT|ULTRA\s*SONIC|ULTRASONIC|SONIC|\bHEAT\b|\bEND\b|ENDFOLD|CENTRE|CENTER|POND|GULUNG|\bROLL\b|POTONG|\bSEW\b|JAHIT|LOOP|MITER|MANHATTAN|\bPRESS\b|FINISH)/i,
  QC:        /(\bQC\b|INSPEK|QUALITY|\bCHECK\b|SORTIR)/i,
  Gudang:    /(\bPACK\b|PACKING|GUDANG|LOGISTIK|KIRIM|DELIVERY)/i,
};

// Cek apakah satu potongan teks (mis. "END FOLD") termasuk divisi apa
function detectStepDivisi(stepText) {
  const s = String(stepText || '').toUpperCase().trim();
  if (!s) return null;
  if (STEP_KEYWORDS.Produksi.test(s))  return 'Produksi';
  if (STEP_KEYWORDS.Finishing.test(s)) return 'Finishing';
  if (STEP_KEYWORDS.QC.test(s))        return 'QC';
  if (STEP_KEYWORDS.Gudang.test(s))    return 'Gudang';
  return null;
}

// Parse teks rute `>>` dari kolom Spec. (format baru) maupun Item Name [Spec] (format lama)
function parseRouteFromSpec(specText, factoryName = '', itemGroup = '') {
  const txt = String(specText || '').toUpperCase();
  const fnRaw = String(factoryName || '').trim();
  const fn = fnRaw.toUpperCase();
  const grp = String(itemGroup || '').toUpperCase();
  const bracket = txt.match(/\[([^\]]+)\]/);
  const rawText = bracket ? bracket[1] : txt;
  const rawSteps = rawText.split('>>').map(s => s.trim()).filter(Boolean);

  // Deteksi area & mesin default dari teks Spec., Factory Name, atau Item Group
  let areaProd = 'Flexo';
  let defaultMesin = 'Flexo 1';
  if (txt.includes('WOVEN') || fn.includes('WOVEN') || grp.includes('WOVEN')) {
    areaProd = 'Woven';
    defaultMesin = fn === '00' ? '00 (Belum Ada Mesin)' : 'MC.03 Woven';
  } else if (txt.includes('SCREEN') || fn.includes('SCREEN') || grp.includes('SCREEN')) {
    areaProd = 'Screen';
    defaultMesin = 'Screen 1';
  } else if (txt.includes('DTF') || fn.includes('DTF') || grp.includes('DTF')) {
    areaProd = 'DTF';
    defaultMesin = 'DTF 1';
  } else if (txt.includes('FLEXO') || fn.includes('FLEXO') || grp.includes('FLEXO')) {
    areaProd = 'Flexo';
    defaultMesin = 'Flexo 1';
  } else if (fn === '00') {
    defaultMesin = '00 (Belum Ada Mesin)';
  }

  const mesin = resolveMachineName(fnRaw, defaultMesin);

  const labelFor = (divisi) => {
    if (divisi === 'Produksi') return areaProd === 'Woven' ? 'Tenun (Woven)' : `Cetak (${areaProd})`;
    if (divisi === 'Finishing') return 'Finishing';
    if (divisi === 'QC') return 'QC';
    return 'Gudang (Pack)';
  };

  // Pastikan teks benar-benar berisi rute (ada `[...]`, ada `>>`, atau kata tahap tunggal)
  // agar nama barang biasa pada format Excel lama tidak salah terdeteksi sebagai rute.
  const isSingleKnownStep = rawSteps.length === 1 &&
    /^(WOVEN|SCREEN(\s*PRINT)?|FLEXO|DTF|FINISHING|END\s*FOLD|CENT(RE|ER)\s*FOLD|ULTRA\s*SONIC|ULTRASONIC|SONIC|GULUNG.*|QC|PACK|PACKING|GUDANG|LOGISTIK)$/i.test(rawSteps[0]);
  const hasRouteHint = Boolean(bracket) || rawText.includes('>>') || isSingleKnownStep;

  const steps = [];
  if (hasRouteHint) {
    for (const part of rawSteps) {
      const divisi = detectStepDivisi(part);
      if (!divisi) continue;

      const existing = steps.find(st => st.divisi === divisi);
      if (existing) {
        // Gabungkan sub-tahap divisi yang sama (mis. ULTRA SONIC >> CENTRE FOLD) jadi 1 tahap
        existing.detail = existing.detail ? `${existing.detail} >> ${part}` : part;
      } else {
        steps.push({
          divisi,
          label: labelFor(divisi),
          detail: part,
          status: 'MENUNGGU'
        });
      }
    }
  }

  // Fallback rute standar jika Spec. kosong atau tidak ada kata kunci tahap yang dikenali
  if (steps.length === 0) {
    steps.push({
      divisi: 'Produksi',
      label: labelFor('Produksi'),
      detail: rawSteps[0] || areaProd,
      status: 'MENUNGGU'
    });
    if (areaProd !== 'DTF') {
      steps.push({
        divisi: 'Finishing',
        label: 'Finishing',
        detail: 'Finishing / Potong',
        status: 'MENUNGGU'
      });
    }
    steps.push({ divisi: 'QC', label: 'QC', detail: 'Inspeksi Kualitas', status: 'MENUNGGU' });
  }

  // Aturan wajib: Gudang/Logistik selalu ada di paling akhir agar JO bisa ditutup (Terkirim/GR2)
  const gudangIdx = steps.findIndex(s => s.divisi === 'Gudang');
  if (gudangIdx === -1) {
    steps.push({
      divisi: 'Gudang',
      label: 'Gudang (Pack)',
      detail: 'Siap Kirim / Serah',
      status: 'MENUNGGU'
    });
  } else if (gudangIdx !== steps.length - 1) {
    const [gudangStep] = steps.splice(gudangIdx, 1);
    steps.push(gudangStep);
  }

  // Wajib cek kelengkapan material jika rute JO melewati tahap Produksi
  const needsReadinessCheck = steps.some(st => st.divisi === 'Produksi');

  return { areaProd, mesin, steps, needsReadinessCheck };
}

// Syarat Dinamis Kesiapan Material (Opsi B)
function getDynamicRequirements(jo) {
  const a = (jo.area || '').toLowerCase();
  if (a === 'flexo' || a === 'screen') return ['Material', 'Plat/Film', 'Sampel'];
  if (a === 'woven') return ['Benang/Material', 'Program/Sampel'];
  return ['Bahan', 'Desain/Alat'];
}

function getCurrentStepIdx(jo) {
  return jo.steps.findIndex(s => s.status !== 'SELESAI');
}

function getBoardColumn(jo) {
  if (jo.terkirim) return 'terkirim';
  if (jo.readiness !== 'SIAP') return 'belum_siap';
  const idx = getCurrentStepIdx(jo);
  if (idx === -1) return 'siap_kirim';
  const st = jo.steps[idx];
  if (st.divisi === 'Produksi') return st.status === 'MENUNGGU' ? 'antre' : 'produksi';
  if (st.divisi === 'Finishing') return 'finishing';
  if (st.divisi === 'QC') return 'qc';
  return 'siap_kirim';
}

function getShortTail(jobOrderNo) {
  const m = String(jobOrderNo || '').match(/(\d{3,4})$/);
  return m ? m[1] : String(jobOrderNo).slice(-4);
}