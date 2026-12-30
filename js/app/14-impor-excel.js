'use strict';

// ============================================================
// 14. MESIN IMPOR BATCH EXCEL ECOUNT (14 KOLOM + KATEGORI DITOLAK)
// ============================================================

// Customer internal yang memang sengaja tidak dimasukkan (tidak masuk tabel error)
const BLOCKED_CUSTOMERS = ['KANTOR'];

function isKantorCustomer(custName) {
  const cleaned = cleanStr(custName).toUpperCase();
  if (!cleaned) return false;
  return BLOCKED_CUSTOMERS.some(blocked => cleaned === blocked.toUpperCase());
}

// Dipakai oleh form JO Manual (menolak KANTOR maupun nama kosong)
function isBlockedCustomer(custName) {
  return !cleanStr(custName) || isKantorCustomer(custName);
}

// Menolak Progress Status yang sudah G2 / GR2 / Selesai
function isBlockedProgressStatus(statusText) {
  const s = cleanStr(statusText);
  if (!s) return false;
  return /\b(G2|GR2)\b|^SELESAI$/i.test(s);
}

function parseDateCell(val) {
  if (!val && val !== 0) return '';
  if (val instanceof Date && !isNaN(val)) {
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, '0');
    const d = String(val.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  if (typeof val === 'number' && val > 25000 && val < 70000) {
    const dt = new Date(Math.round((val - 25569) * 86400 * 1000));
    if (!isNaN(dt.getTime())) return dt.toISOString().slice(0, 10);
  }

  // Pastikan tanggal benar-benar ada di kalender (mis. tolak 35/05/2026)
  const formatValidDate = (yrNum, monNum, dayNum) => {
    const dt = new Date(Date.UTC(yrNum, monNum - 1, dayNum));
    const ok =
      dt.getUTCFullYear() === yrNum &&
      dt.getUTCMonth() === monNum - 1 &&
      dt.getUTCDate() === dayNum;
    if (!ok) return '';
    return `${yrNum}-${String(monNum).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
  };

  const s = cleanStr(val);
  const m2 = s.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
  if (m2) return formatValidDate(parseInt(m2[1], 10), parseInt(m2[2], 10), parseInt(m2[3], 10));

  const m1 = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})/);
  if (m1) {
    const yr = parseInt(m1[3].length === 2 ? ('20' + m1[3]) : m1[3], 10);
    const p1 = parseInt(m1[1], 10), p2 = parseInt(m1[2], 10);
    const day = p2 > 12 ? p2 : p1;
    const mon = p2 > 12 ? p1 : p2;
    return formatValidDate(yr, mon, day);
  }

  const monMap = { jan:'01', feb:'02', mar:'03', apr:'04', mei:'05', may:'05', jun:'06', jul:'07', agu:'08', aug:'08', sep:'09', okt:'10', oct:'10', nov:'11', des:'12', dec:'12' };
  const m3 = s.match(/^(\d{1,2})[\s\-\/]([A-Za-z]{3})[a-z]*[\s\-\/](\d{2,4})/i);
  if (m3 && monMap[m3[2].toLowerCase()]) {
    const yr = parseInt(m3[3].length === 2 ? ('20' + m3[3]) : m3[3], 10);
    return formatValidDate(yr, parseInt(monMap[m3[2].toLowerCase()], 10), parseInt(m3[1], 10));
  }
  return '';
}

function parseNumCell(val) {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  let s = cleanStr(val).replace(/[^\d.,-]/g, '');
  if (!s) return 0;
  if (s.includes(',') && s.includes('.')) {
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) s = s.replace(/\./g, '').replace(',', '.');
    else s = s.replace(/,/g, '');
  } else if (/^\-?\d{1,3}(,\d{3})+$/.test(s)) {
    s = s.replace(/,/g, '');
  } else if (/^\-?\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, '');
  } else {
    s = s.replace(',', '.');
  }
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : 0;
}

function extractSheetRowsSmart(ws) {
  const aoa = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
  let headerRowIdx = 0;
  for (let i = 0; i < Math.min(aoa.length, 20); i++) {
    const joined = (aoa[i] || []).map(c => cleanStr(c).toLowerCase()).join(' | ');
    if (/job\s*order\s*no|no\.?\s*jo/.test(joined) && /flight|customer|item\s*code|item\s*name/.test(joined)) {
      headerRowIdx = i;
      break;
    }
  }
  const rawHeaders = (aoa[headerRowIdx] || []).map((h, idx) => cleanStr(h) || ('COL_' + idx));
  const rows = [];
  for (let r = headerRowIdx + 1; r < aoa.length; r++) {
    const arr = aoa[r] || [];
    if (arr.every(v => cleanStr(v) === '')) continue;
    const obj = {};
    rawHeaders.forEach((h, idx) => { obj[h] = arr[idx] ?? ''; });
    rows.push(obj);
  }
  return { rows, headerRowIdx };
}

function parseCsvTextSmart(txt) {
  const rawLines = String(txt || '').replace(/^\uFEFF/, '').split(/\r?\n/).filter(l => l.trim());
  if (rawLines.length < 2) return { rows: [], headerRowIdx: 0 };
  let headerRowIdx = 0;
  for (let i = 0; i < Math.min(rawLines.length, 15); i++) {
    if (/job\s*order\s*no|no\.?\s*jo/i.test(rawLines[i])) {
      headerRowIdx = i;
      break;
    }
  }
  const rows = parseCsvText(rawLines.slice(headerRowIdx).join('\n'));
  return { rows, headerRowIdx };
}

function buildImportPreview(rawRows, headerRowIdx = 0) {
  const emptyStats = { headerRowIdx, footerDropped: 0, mergedRows: 0, normalizedCount: 0, rejectedCount: 0, newMachines: [] };
  if (!rawRows.length) {
    return {
      baru: [], update: [], skip: [], anomali: [],
      fatalError: 'File kosong atau tidak ada baris data.',
      cleanStats: emptyStats
    };
  }

  const keys = Object.keys(rawRows[0]);
  const findKey = (patterns, excludePatterns = []) => keys.find(k => {
    const lk = cleanStr(k).toLowerCase();
    if (excludePatterns.some(ex => ex.test(lk))) return false;
    return patterns.some(p => p.test(lk));
  });

  const kDate   = findKey([/^date$/i, /tgl\.?\s*jo/i, /jo\s*date/i], [/delivery/i, /sales/i]);
  const kJo     = findKey([/^job\s*order\s*no/i, /no\.?\s*jo/i, /^jo$/i]);
  const kFlight = findKey([/flight/i, /no\.?\s*so/i]);
  const kPo     = findKey([/p\.?o\.?\s*cust/i, /^po$/i, /p\.?o\.?\s*no/i]);
  const kCust   = findKey([/customer\s*\/\s*vendor/i, /vendor\s*name/i, /customer\s*name/i, /customer/i, /pelanggan/i], [/p\.?o\.?/i]);
  const kCode   = findKey([/item\s*code/i, /kode\s*barang/i]);
  const kName   = findKey([/^item\s*name$/i, /item\s*name/i, /nama\s*barang/i], [/group/i]);
  const kSpec   = findKey([/^spec\.?$/i, /spec\.?\s*name/i, /rute/i], [/width/i, /length/i, /\bmm\b/i]);
  const kSize   = findKey([/width.*length/i, /spec\.\s*width/i, /ukuran/i, /^size$/i]);
  const kQtySo  = findKey([/qty\.?\s*so/i]);
  const kQtyBom = findKey([/qty\.?\s*bom/i, /qty\.?\s*prod/i, /job\s*order\s*quant/i, /jo\s*qty/i, /^qty$/i, /quantity/i]);
  const kGroup  = findKey([/item\s*group/i, /group\s*i\s*name/i, /kategori/i]);
  const kDeliv  = findKey([/sales\s*delivery\s*date/i, /delivery\s*date/i, /tgl\.?\s*kirim/i, /deadline/i, /due\s*date/i]);
  const kProg   = findKey([/progress\s*status/i, /^status$/i]);
  const kFac    = findKey([/factory\s*name/i, /^factory$/i, /lokasi/i, /mesin/i]);

  if (!kJo) {
    return {
      baru: [], update: [], skip: [], anomali: [],
      fatalError: 'Kolom "Job Order No." tidak ditemukan. Pastikan file memakai template Input Jo - Produksi App.',
      cleanStats: emptyStats
    };
  }

  const grouped = new Map();
  const newMachineSet = new Set();
  let footerDropped = 0;
  let mergedRows = 0;
  let normalizedCount = 0;

  for (const r of rawRows) {
    // Simpan nilai asli sel tanggal agar tipe Date / angka Excel tidak rusak
    const rawDateCell = kDate ? r[kDate] : '';
    // Ubah ke teks hanya untuk cek baris Total/Subtotal (kalau bukan Date)
    const rawDateCol = (rawDateCell instanceof Date) ? '' : cleanStr(rawDateCell);
    const rawJo = cleanStr(r[kJo]);

    const isSummaryFirstCol =
      /^(total|subtotal|sub\s*total|grand\s*total|jumlah|sum|page|halaman)/i.test(rawDateCol) ||
      /sub\s*total\s*\(\d+/i.test(rawDateCol) ||
      /^\d{1,2}\/\d{1,2}\/\d{4}\s+\d{1,2}:\d{2}/.test(rawDateCol);
    const isSummaryJoCol =
      !rawJo ||
      /^(total|subtotal|sub\s*total|grand\s*total|jumlah|sum|page|halaman)/i.test(rawJo);

    if (isSummaryFirstCol || isSummaryJoCol) {
      footerDropped++;
      continue;
    }

    const joNo = normalizeJoNo(rawJo);
    if (joNo !== rawJo) normalizedCount++;

    const qtyBom = kQtyBom ? Math.round(parseNumCell(r[kQtyBom])) : 0;
    const qtySo = kQtySo ? Math.round(parseNumCell(r[kQtySo])) : 0;
    const qtyUse = qtyBom > 0 ? qtyBom : qtySo;

    const rawCust = kCust ? cleanStr(r[kCust]) : '';
    const custClean = rawCust ? normalizeCustomerName(rawCust) : '';
    if (rawCust && custClean !== rawCust) normalizedCount++;

    const rawFlight = kFlight ? cleanStr(r[kFlight]) : '';
    const flightClean = normalizeFlightNo(rawFlight);
    if (rawFlight && flightClean !== rawFlight) normalizedCount++;

    const rawPo = kPo ? cleanStr(r[kPo]) : '';
    const rawItemName = kName ? cleanStr(r[kName]) : '';
    const rawSpecRoute = kSpec ? cleanStr(r[kSpec]) : '';
    const rawSizeSpec = kSize ? cleanStr(r[kSize]) : '';
    const rawGroup = kGroup ? cleanStr(r[kGroup]) : '';
    const code = kCode ? cleanStr(r[kCode]).toUpperCase() : '';
    const fac = kFac ? (cleanStr(r[kFac]) || 'Factory Finishing') : 'Factory Finishing';
    const progressStatus = kProg ? cleanStr(r[kProg]) : '';

    const routeSource = rawSpecRoute || rawItemName;
    const cleanItemName = rawItemName.replace(/\s*\[[^\]]+\]/, '').trim() || rawItemName || '-';
    const combinedSpec = rawSpecRoute ? `${cleanItemName} [${rawSpecRoute}]` : rawItemName;

    // Baca langsung dari nilai asli sel (rawDateCell & rawDelivCell)
    const parsedJoDate = kDate ? parseDateCell(rawDateCell) : '';
    const rawDelivCell = kDeliv ? r[kDeliv] : '';
    const parsedDeliv = rawDelivCell ? parseDateCell(rawDelivCell) : '';

    if (!grouped.has(joNo)) {
      const parsed = parseRouteFromSpec(routeSource, fac, rawGroup);
      // Wajib cek kelengkapan material jika rute JO masuk ke tahap Produksi
      const needsCheck = Array.isArray(parsed.steps) && parsed.steps.some(
        s => String(s.divisi || '').trim().toLowerCase() === 'produksi'
      );
      

      grouped.set(joNo, {
        job_order_no: joNo,
        flight_no: flightClean,
        po_customer: rawPo || 'INTERNAL',
        customer_name: custClean,
        item_code: code,
        item_name: cleanItemName,
        spec_route: rawSpecRoute,
        spec: combinedSpec,
        size_spec: rawSizeSpec,
        item_group: rawGroup,
        items: [{ code, name: cleanItemName, spec: rawSpecRoute, size: rawSizeSpec, qty: qtyUse }],
        qty_so: qtySo,
        qty_bom: qtyBom,
        qty_produksi: qtyUse,
        jo_date: parsedJoDate || TODAY_ISO,
        delivery_date: parsedDeliv || '',
        delivery_missing: !parsedDeliv,
        progress_ecount: progressStatus || 'In Process PPIC',
        factory_ecount: fac,
        area: parsed.areaProd,
        mesin: parsed.mesin,
        steps: parsed.steps,
        penting: false,
        tinta: ['Flexo', 'Screen', 'Screen Print'].includes(parsed.areaProd)
          ? (window.PP && PP.deteksiTintaDariItem ? PP.deteksiTintaDariItem(cleanItemName) : '')
          : '',
        readiness: needsCheck ? 'BELUM_DICEK' : 'SIAP',
        hold_reason: '', hold_note: '',
        scheduled_today: false, carry_over: false,
        gudang_diterima: false, terkirim: false,
        qty_baik_akhir: 0, qty_reject_akhir: 0,
        flag_qty_anomali: (qtyBom > 0 && qtySo > 0 && qtyBom < qtySo),
        belum_ada_mesin: (fac === '00'),
        sumber_input: 'EXCEL_BATCH',
      });
    } else {
      mergedRows++;
      const g = grouped.get(joNo);
      g.items.push({ code, name: cleanItemName, spec: rawSpecRoute, size: rawSizeSpec, qty: qtyUse });
      g.qty_so += qtySo;
      g.qty_bom += qtyBom;
      g.qty_produksi += qtyUse;
      if (parsedDeliv && g.delivery_missing) {
        g.delivery_date = parsedDeliv;
        g.delivery_missing = false;
      }
      // Pecah daftar ukuran per ", " agar yang dicek adalah ukuran utuh, bukan potongan teks
      if (rawSizeSpec && !g.size_spec.split(', ').includes(rawSizeSpec)) {
        g.size_spec = g.size_spec ? `${g.size_spec}, ${rawSizeSpec}` : rawSizeSpec;
      }
      g.flag_qty_anomali = (g.qty_bom > 0 && g.qty_so > 0 && g.qty_bom < g.qty_so);
      if (!g.tinta && ['Flexo', 'Screen', 'Screen Print'].includes(g.area) && window.PP && PP.deteksiTintaDariItem) {
        g.tinta = PP.deteksiTintaDariItem(cleanItemName);
      }
    }
  }

  const baru = [], update = [], skip = [], anomali = [];
  let rejectedCount = 0;

  for (const cand of grouped.values()) {
    if (cand.items.length > 1) cand.item_name = `${cand.item_name} (${cand.items.length} ukuran)`;

    // 1. KANTOR dipisahkan langsung sebagai pengecualian disengaja (tidak dijejerkan di tabel error)
    if (isKantorCustomer(cand.customer_name)) {
      rejectedCount++;
      skip.push({ ...cand, skipCategory: 'kantor', skipReason: 'KANTOR (sengaja tidak dimasukkan)' });
      continue;
    }

    // 2. Cek error input & status G2 -> masuk tabel detail error saat kartu Ditolak diklik
    const rejectReasons = [];
    if (!cleanStr(cand.customer_name)) rejectReasons.push('Customer kosong');
    if (kQtySo ? (cand.qty_so <= 0) : (cand.qty_produksi <= 0)) rejectReasons.push('Qty. SO kosong');
    if (cand.delivery_missing) rejectReasons.push('Sales Delivery kosong');
    if (isBlockedProgressStatus(cand.progress_ecount)) rejectReasons.push(`Status ${cand.progress_ecount}`);

    if (rejectReasons.length > 0) {
      rejectedCount++;
      skip.push({ ...cand, skipCategory: 'error', skipReason: rejectReasons.join(', ') });
      continue;
    }

    if (cand.mesin && !cand.mesin.startsWith('00')) {
      const listMachines = (typeof state !== 'undefined' && Array.isArray(state.machines)) ? state.machines : MACHINES;
      if (!listMachines.some(m => m.id.toLowerCase() === cand.mesin.toLowerCase())) {
        newMachineSet.add(cand.mesin);
      }
    }

    if (cand.belum_ada_mesin) anomali.push(`${cand.job_order_no}: Factory "00" (perlu pilih mesin).`);
    if (cand.flag_qty_anomali) anomali.push(`${cand.job_order_no}: Qty BOM < Qty SO.`);

    // 3. Cek apakah sudah ada di sistem (Anti-Timpa)
    const existing = state.jos.find(x => x.job_order_no === cand.job_order_no);
    if (!existing) {
      baru.push(cand);
    } else if (existing.terkirim) {
      skip.push({ ...cand, skipCategory: 'existing', skipReason: 'Sudah terkirim (Anti-Timpa)' });
    } else if (
      existing.qty_produksi !== cand.qty_produksi ||
      (Number(existing.qty_so) || 0) !== cand.qty_so ||
      (existing.item_code || '') !== (cand.item_code || '') ||
      (existing.item_name || '') !== (cand.item_name || '') ||
      (Array.isArray(existing.items) ? existing.items.length : 0) !== cand.items.length ||
      existing.delivery_date !== cand.delivery_date ||
      existing.progress_ecount !== cand.progress_ecount ||
      existing.flight_no !== cand.flight_no ||
      existing.po_customer !== cand.po_customer ||
      existing.customer_name !== cand.customer_name ||
      (existing.size_spec || '') !== (cand.size_spec || '') ||
      (existing.item_group || '') !== (cand.item_group || '') ||
      (existing.spec_route || '') !== (cand.spec_route || '')
    ) {
      update.push(cand);
    } else {
      skip.push({ ...cand, skipCategory: 'existing', skipReason: 'Tidak ada perubahan' });
    }
  }

  const newMachines = [...newMachineSet];
  if (newMachines.length > 0) {
    anomali.push(`Mesin baru akan ditambahkan otomatis: ${newMachines.join(', ')}.`);
  }

  return {
    baru, update, skip, anomali,
    fatalError: '',
    cleanStats: { headerRowIdx, footerDropped, mergedRows, normalizedCount, rejectedCount, newMachines }
  };
}

function parseCsvText(txt) {
  const lines = txt.split(/\r?\n/).filter(l => l.trim());
  if (lines.length < 2) return [];
  const sep = lines[0].includes('\t') ? '\t' : (lines[0].includes(';') ? ';' : ',');
  const splitLine = (line) => {
    const out = []; let cur = ''; let inQ = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') { inQ = !inQ; continue; }
      if (ch === sep && !inQ) { out.push(cur); cur = ''; continue; }
      cur += ch;
    }
    out.push(cur);
    return out;
  };
  const headers = splitLine(lines[0]).map(h => h.trim());
  return lines.slice(1).map(l => {
    const vals = splitLine(l);
    const obj = {};
    headers.forEach((h, i) => obj[h] = vals[i] ?? '');
    return obj;
  });
}