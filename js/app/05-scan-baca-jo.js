'use strict';

// ============================================================
// v6 ENGINE: DATA CLEANING + PDF ZONA PT BAL + SCAN KERTAS JO (OCR)
// ============================================================
function cleanStr(val) {
  return String(val ?? '')
    .replace(/[\u00A0\u200B\uFEFF]/g, ' ')
    .replace(/[\r\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function normalizeCustomerName(val) {
  let s = cleanStr(val);
  if (!s) return 'KANTOR';
  s = s.replace(/^P\.?\s*T\.?\s+/i, 'PT. ').replace(/^C\.?\s*V\.?\s+/i, 'CV. ');
  s = s.replace(/[;,]+$/, '').trim();
  return s || 'KANTOR';
}

function normalizeJoNo(val) {
  const s = cleanStr(val).toUpperCase().replace(/\s+/g, '').replace(/^J0(?=\d{8,})/, 'JO');
  const m = s.match(/J[O0]\d{8,20}/);
  return m ? m[0].replace(/^J0/, 'JO') : s;
}

function normalizeFlightNo(val) {
  let s = cleanStr(val).toUpperCase().replace(/\s*\/\s*/g, '/');
  if (!s || s === '0' || s === 'N/A' || s === 'NONE') return '-';
  return s;
}

// Kertas JOB ORDER PT BAL: dibaca dari isi teks (bukan posisi), jadi tahan foto miring
function parsePtbalText(rawText) {
  const lines = String(rawText || '').split(/\r?\n/).map(l => l.replace(/[|\[\]{}]/g, ' ').replace(/»/g, '>>').replace(/\s+/g, ' ').trim()).filter(Boolean);
  const all = lines.join('\n');
  const joM = all.match(/(?:J|3|1)[O0Q]\s?(2\d{14})(?!\d)/i);
  const codeM = all.match(/\bFG\d{6,10}\b/i);
  if (!/JOB\s*ORDER/i.test(all) || (!joM && !codeM)) return null;
  const flM = all.match(/\b([A-Z]{2,5}\d{1,3})\s?\/\s?(\d{3,5})\b/);
  const t = lines.findIndex(l => /JOB\s*ORDER/i.test(l));
  const k = lines.findIndex((l, i) => i > t && /KET|TAMBAHAN|TGL/i.test(l));
  const head = lines.slice(t, k < 0 ? t + 3 : k).join(' ').replace(flM ? flM[0] : '', '');
  const cp = head.match(/\b((?:PT|CV|UD)\b[^\/]*)(?:\/\s*(.*))?$/i);
  const sel = all.search(/selesai/i);
  const d = sel < 0 ? null : all.slice(sel).match(/(\d{2})\s?\/\s?(\d{2})\s?\/\s?(20\d{2})/);
  const qLine = lines.find(l => /\d\s*PCS\b/i.test(l)) || '';
  const nums = (qLine.match(/\d{1,3}(?:[.,]\d{3})+|\b\d{2,7}(?=\s*PCS)/gi) || []).map(n => parseInt(n.replace(/[.,]/g, ''), 10));
  const qty = nums.length ? nums[nums.length - 1] : 0;
  const qtySo = nums.length >= 3 && nums[0] <= qty ? nums[0] : 0;
  const n1 = all.match(/\b[A-Z]{1,5}\d{3,}_[A-Z0-9_]+/i);
  const tail = all.match(/FG\d{6,10}[^A-Z0-9\n]*([A-Z0-9]{1,4})_\s*PN\d/i); // sisa nama yang terpotong baris
  const nama = !n1 ? '' : /_PN\d/i.test(n1[0]) ? n1[0].split(/_PN\d/i)[0] : n1[0] + (tail ? tail[1] : '');
  const a = lines.findIndex(l => />>|^\W*(FLEXO|WOVEN|SCREEN|DTF|OFFSET|ROTARY|DIGITAL|HEAT|LASER)\b/i.test(l));
  const b = lines.findIndex((l, i) => i > a && /\d\s*x\s*\d|Kode|Barang/i.test(l));
  const rute = a < 0 ? '' : lines.slice(a, b < 0 ? a + 4 : b).join(' ').split('>>').map(x => x.replace(/[^A-Z0-9 .\-]/gi, '').trim().toUpperCase()).filter(Boolean).join(' >> ');
  const r = {
    jo: joM ? 'JO' + joM[1] : '',
    flight: flM ? (flM[1] + '/' + flM[2]) : '',
    cust: cp ? normalizeCustomerName(cp[1].trim()) : '',
    po: cp && cp[2] ? cp[2].trim() : '',
    itemCode: codeM ? codeM[0].toUpperCase() : '',
    qty, qtySo, qtyBom: qty,
    deliv: d ? `${d[3]}-${d[2]}-${d[1]}` : '',
    spec: rute ? `${nama} [${rute}]` : nama,
    factory: ''
  };
  r.foundFields = [['jo', 'No. JO'], ['flight', 'Flight'], ['cust', 'Customer'], ['qty', 'Qty'], ['spec', 'Item/Rute'], ['deliv', 'Tgl Kirim'], ['po', 'PO']].filter(x => r[x[0]]).map(x => x[1]);
  return r;
}

function extractJoFieldsFromText(rawText, fileName = '') {
  const bal = parsePtbalText(rawText);
  if (bal) return bal;
  const txt = String(rawText || '').replace(/\r/g, '\n');
  const flat = txt.replace(/\s+/g, ' ');
  const combined = (fileName + '\n' + txt);

  // 1. Job Order No.
  const joM = combined.match(/\b(J[O0]\d{8,20})\b/i)
    || combined.match(/Job\s*Order\s*No\.?\s*[:#-]?\s*([A-Z0-9\-\/]{6,24})/i);
  const jo = joM ? normalizeJoNo(joM[1]) : '';

  // 2. Flight Number (mis. HNM12/0640, ZRA01/0401)
  const flM = txt.match(/Flight\s*(?:No\.?|Number)?\s*[:#-]?\s*([A-Z0-9]{2,8}\s*\/\s*\d{3,6})/i)
    || combined.match(/\b([A-Z]{2,5}\d{1,3}\/\d{3,6})\b/i);
  const flight = flM ? normalizeFlightNo(flM[1]) : '';

  // 3. P.O Customer
  const poM = txt.match(/\bP\.?\s*O\b\.?\s*(?:No\.?|Customer)?\s*[:#-]?\s*([A-Z0-9][A-Z0-9\-\/ .]{2,34})/i);
  const po = poM ? cleanStr(poM[1]).split(/\s{2,}|Delivery|Date|Customer|Flight/i)[0].trim() : '';

  // 4. Customer Name
  let cust = '';
  const custLineM = txt.match(/(?:Customer(?:\s*Name)?|Buyer|Pelanggan)\s*[:#-]?\s*([^\n]{3,80})/i);
  if (custLineM) {
    cust = cleanStr(custLineM[1]).split(/\s+(?:PO|P\.O|Flight|Date|Delivery|Job Order|Item)/i)[0].trim();
  }
  if (!cust) {
    const ptM = txt.match(/\b((?:PT|CV)\.?\s+[A-Z0-9][A-Z0-9 .,&\-]{3,65})/i);
    if (ptM) cust = cleanStr(ptM[1]).split(/\s{2,}|\n/)[0].trim();
  }
  if (cust) cust = normalizeCustomerName(cust);

  // 5. Item Code (FG...)
  const codeM = txt.match(/\b((?:FG|PF|WL|HT|DTF|SF)\d{4,12})\b/i);
  const itemCode = codeM ? codeM[1].toUpperCase() : '';

  // 6. Spec / Rute [ ... >> ... ]
  let spec = '';
  const routeLineM = txt.match(/([^\n]{0,80}\[[^\]]{3,160}(?:>>|FLEXO|WOVEN|SCREEN|DTF|CUT|FOLD|QC)[^\]]*\])/i);
  if (routeLineM) {
    spec = cleanStr(routeLineM[1]);
    spec = spec.replace(/^(?:Item\s*Name|Spec(?:ification)?|Description)\s*[:#-]?\s*/i, '').trim();
  } else {
    const itemLineM = txt.match(/(?:Item\s*Name(?:\s*\[Spec\s*Name\])?|Nama\s*Barang)\s*[:#-]?\s*([^\n]{4,140})/i);
    if (itemLineM) spec = cleanStr(itemLineM[1]);
  }

  // 7. Qty Produksi / BOM / Order
  let qty = 0;
  const qtyPatterns = [
    /(?:Job\s*Order\s*Qty|JO\s*Qty|Qty\.?\s*Produksi|Qty\.?\s*BOM|BOM\s*Qty|Production\s*Qty|Order\s*Qty|Quantity)\s*[:#-]?\s*([\d.,]{2,14})/i,
    /([\d]{1,3}(?:[.,]\d{3})+)\s*(?:pcs|pc|ea|lembar|roll)\b/i
  ];
  for (const pat of qtyPatterns) {
    const qm = txt.match(pat);
    if (qm) {
      const n = Math.round(parseNumCell(qm[1]));
      if (n > 0) { qty = n; break; }
    }
  }

  // 8. Delivery Date
  let deliv = '';
  const delivM = txt.match(/(?:Delivery\s*Date|Tgl\.?\s*Kirim|Due\s*Date|ETD|Deadline)\s*[:#-]?\s*([0-9]{1,4}[\/\-][0-9A-Za-z]{1,3}[\/\-][0-9]{2,4})/i);
  if (delivM) deliv = parseDateCell(delivM[1]);
  if (!deliv) {
    const allDates = [...flat.matchAll(/\b(\d{4}[\/\-]\d{1,2}[\/\-]\d{1,2}|\d{1,2}[\/\-]\d{1,2}[\/\-]\d{4})\b/g)]
      .map(m => parseDateCell(m[1])).filter(Boolean);
    if (allDates.length) deliv = allDates[allDates.length - 1];
  }

  // 9. Factory
  const facM = txt.match(/Factory(?:\s*Name)?\s*[:#-]?\s*([^\n]{2,45})/i);
  const factory = facM ? cleanStr(facM[1]).split(/\s{2,}|Progress|Status/i)[0].trim() : '';

  const foundFields = [];
  if (jo) foundFields.push('No. JO');
  if (flight) foundFields.push('Flight');
  if (cust) foundFields.push('Customer');
  if (qty) foundFields.push('Qty');
  if (spec) foundFields.push('Item/Rute');
  if (deliv) foundFields.push('Tgl Kirim');
  if (po) foundFields.push('PO');

  return { jo, flight, po, cust, itemCode, spec, qty, deliv, factory, foundFields };
}

async function ensurePdfJs() {
  if (window.pdfjsLib) return window.pdfjsLib;
  await loadScriptOnce('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js');
  if (!window.pdfjsLib) throw new Error('PDF.js gagal diinisialisasi.');
  window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  return window.pdfjsLib;
}

async function ensureTesseract() {
  if (window.Tesseract) return window.Tesseract;
  await loadScriptOnce('https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js');
  if (!window.Tesseract) throw new Error('Tesseract OCR gagal diinisialisasi.');
  return window.Tesseract;
}

// Template Zona Tetap Job Order ECOUNT PT BAL (koordinat pecahan tepat di dalam batas garis sel)
const ZONA_PTBAL = {
  flight: [0.580, 0.012, 0.950, 0.062],
  cust:   [0.115, 0.045, 0.470, 0.082],
  kotak:  [0.735, 0.099, 0.912, 0.145],
  kode:   [0.091, 0.198, 0.171, 0.242],
  item:   [0.178, 0.198, 0.361, 0.295],
  qty_so: [0.554, 0.198, 0.635, 0.242],
  qty_pr: [0.643, 0.198, 0.728, 0.242],
  qty_bm: [0.736, 0.198, 0.825, 0.242]
};

function enhanceCanvasForOcr(canvas) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const im = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = im.data;
  for (let i = 0; i < d.length; i += 4) {
    const g = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    const v = Math.min(255, Math.max(0, (g - 128) * 1.55 + 128));
    d[i] = d[i + 1] = d[i + 2] = v;
  }
  ctx.putImageData(im, 0, 0);
  return canvas;
}

async function preprocessImageForOcr(imgSource) {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = imgSource; });
  const maxW = 1600;
  const scale = img.width > maxW ? (maxW / img.width) : 1;
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.width * scale));
  c.height = Math.max(1, Math.round(img.height * scale));
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  enhanceCanvasForOcr(c);
  return c.toDataURL('image/png');
}

function parseQtyCell(txt) {
  const m = String(txt || '').match(/(\d{1,3}(?:[.,]\d{3})+|\d{2,7})/);
  if (!m) return 0;
  return parseInt(m[1].replace(/[.,]/g, ''), 10) || 0;
}

function parseZonaPtbal(z) {
  const rawKotak = String(z.kotak || '');
  const joM = rawKotak.match(/J[O0]\d{10,16}/i);
  if (!joM) return null; // bukan format template JO PT BAL
  const d = rawKotak.match(/(\d{2})\/(\d{2})\/(20\d{2})/);
  const head = String(z.cust || '').split('\n').filter(l => !/TAMBAHAN|ORDER/i.test(l)).join(' ').trim();
  const cp = head.match(/^(.*)\/\s*([^\/]+)$/) || ['', head, ''];
  const ls = String(z.item || '').split('\n').map(x => x.trim()).filter(Boolean);
  const a = ls.findIndex(l => />>|»|^(FLEXO|WOVEN|SCREEN|DTF|OFFSET|PRINT|DIGITAL|ROTARY|HEAT|LASER|FINISHING)/i.test(l));
  const b = ls.findIndex((l, i) => i > a && /\d\s*x\s*\d|Kode|Barang/i.test(l));
  const nama = ls.slice(0, a < 0 ? 1 : a).join(' ').replace(/\s+/g, ' ').split(/_?PN\d/)[0].trim();
  const rute = a < 0 ? '' : ls.slice(a, b < 0 ? undefined : b).join(' ').replace(/»/g, '>>').replace(/\s+/g, ' ').trim();
  const qBm = parseQtyCell(z.qty_bm);
  const qPr = parseQtyCell(z.qty_pr);
  const qSo = parseQtyCell(z.qty_so);
  const qtyFinal = qBm || qPr || qSo || 0;
  const codeM = String(z.kode || '').match(/\b(?:FG|PF|WL|HT|DTF|SF|[A-Z]{2,4})\d{4,10}\b/i);
  const flM = String(z.flight || '').match(/[A-Z]{2,5}\d{1,3}\s*\/\s*\d{3,5}/i);
  const r = {
    jo: joM[0].toUpperCase().replace(/^J0/, 'JO'),
    flight: flM ? flM[0].replace(/\s/g, '').toUpperCase() : '',
    cust: cp[1].replace(/\s*\/\s*/g, ' ').replace(/\s+/g, ' ').trim(),
    po: cp[2].trim(),
    itemCode: codeM ? codeM[0].toUpperCase() : '',
    qty: qtyFinal,
    qtySo: qSo,
    qtyProses: qPr,
    qtyBom: qBm,
    deliv: d ? `${d[3]}-${d[2]}-${d[1]}` : '',
    spec: rute ? `${nama} [${rute}]` : nama,
    factory: ''
  };
  r.foundFields = [
    ['jo', 'No. JO'], ['flight', 'Flight'], ['cust', 'Customer'],
    ['itemCode', 'Kode Barang'], ['qty', 'Qty'], ['spec', 'Item/Rute'],
    ['deliv', 'Tgl Kirim'], ['po', 'PO']
  ].filter(x => r[x[0]]).map(x => x[1]);
  return r;
}

async function extractTextFromPdfFile(file, onProgress) {
  const pdfjs = await ensurePdfJs();
  const buf = await file.arrayBuffer();
  const doc = await pdfjs.getDocument({ data: buf }).promise;

  // Langkah 1: Cek teks layer PDF langsung (instan < 0.2 detik jika PDF digital standar)
  let fullText = '';
  const maxPages = Math.min(doc.numPages, 3);
  for (let p = 1; p <= maxPages; p++) {
    if (onProgress) onProgress(`Memeriksa teks PDF hal ${p}/${maxPages}...`, Math.round((p / maxPages) * 20));
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    let lastY = null;
    const chunks = [];
    for (const it of tc.items) {
      const y = it.transform ? Math.round(it.transform[5]) : null;
      if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) chunks.push('\n');
      else if (chunks.length) chunks.push(' ');
      chunks.push(it.str);
      lastY = y;
    }
    fullText += chunks.join('') + '\n';
  }
  if (/J[O0]\d{10,}/i.test(fullText) && /Flight|Customer|PCS/i.test(fullText)) {
    const parsedFast = extractJoFieldsFromText(fullText, file.name);
    if (parsedFast.jo) {
      return { text: fullText, mode: 'PDF_TEKS', pages: doc.numPages, extracted: parsedFast };
    }
  }

  // Langkah 2: Render halaman 1 (skala 2.5 — tajam & aman RAM HP) lalu OCR per Zona Template JO PT BAL
  if (onProgress) onProgress('Merender halaman PDF untuk OCR zona PT BAL...', 25);
  const page1 = await doc.getPage(1);
  const vp = page1.getViewport({ scale: 2.5 });
  const c = document.createElement('canvas');
  c.width = vp.width;
  c.height = vp.height;
  await page1.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;

  const tess = await ensureTesseract();
  const worker = await tess.createWorker('eng');
  try {
    await worker.setParameters({ tessedit_pageseg_mode: '3' });
    const whole = (await worker.recognize(c)).data.text || '';
    const bal = parsePtbalText(whole);
    if (bal && bal.jo && bal.qty) return { text: whole, mode: 'PDF_SCAN_OCR', pages: doc.numPages, extracted: bal };
    await worker.setParameters({ tessedit_pageseg_mode: '6' });
    const z = {};
    const entries = Object.entries(ZONA_PTBAL);
    let idx = 0;
    for (const [k, [x0, y0, x1, y1]] of entries) {
      idx++;
      if (onProgress) onProgress(`Membaca zona JO (${idx}/${entries.length})...`, 25 + Math.round((idx / entries.length) * 65));
      const p = document.createElement('canvas');
      p.width = Math.max(10, Math.round((x1 - x0) * c.width));
      p.height = Math.max(10, Math.round((y1 - y0) * c.height));
      p.getContext('2d').drawImage(c, x0 * c.width, y0 * c.height, p.width, p.height, 0, 0, p.width, p.height);
      enhanceCanvasForOcr(p);
      const out = await worker.recognize(p);
      z[k] = (out.data.text || '').replace(/[|\[\]{}]/g, '').trim();
    }
    const zonaParsed = parseZonaPtbal(z);
    if (zonaParsed) {
      if (onProgress) onProgress('Template JO PT BAL terbaca!', 100);
      return {
        text: Object.entries(z).map(([k, v]) => `[${k}] ${v}`).join('\n'),
        mode: 'PDF_ZONA',
        pages: doc.numPages,
        extracted: zonaParsed
      };
    }

    // Langkah 3: Fallback OCR satu halaman penuh jika bukan template JO PT BAL
    if (onProgress) onProgress('Bukan template standar — OCR halaman penuh...', 90);
    await worker.setParameters({ tessedit_pageseg_mode: '3' });
    enhanceCanvasForOcr(c);
    const fullRes = await worker.recognize(c);
    const txt = fullRes.data.text || '';
    return {
      text: txt,
      mode: 'PDF_SCAN_OCR',
      pages: doc.numPages,
      extracted: extractJoFieldsFromText(txt, file.name)
    };
  } finally {
    await worker.terminate();
  }
}

async function scanJoImageDataUrl(imgDataUrl, fileName, onProgress) {
  if (onProgress) onProgress('Menajamkan kontras foto kertas JO...', 15);
  const cleanUrl = await preprocessImageForOcr(imgDataUrl);
  const tess = await ensureTesseract();
  const res = await tess.recognize(cleanUrl, 'eng', {
    logger: (m) => {
      if (m.status === 'recognizing text' && onProgress) {
        onProgress(`Membaca teks kertas JO (${Math.round((m.progress || 0) * 100)}%)...`, 20 + Math.round((m.progress || 0) * 75));
      }
    }
  });
  const text = (res.data.text || '').trim();
  const extracted = extractJoFieldsFromText(text, fileName || 'foto-jo.jpg');
  return { text, mode: 'FOTO_OCR', extracted };
}

function applyDraftToManualForm(draft) {
  if (!draft) return;
  const map = {
    mJoNo: draft.jo,
    mFlight: draft.flight,
    mPo: draft.po,
    mCust: draft.cust,
    mQty: draft.qty ? String(draft.qty) : '',
    mSpec: draft.spec,
    mDeliv: draft.deliv
  };
  Object.entries(map).forEach(([id, val]) => {
    const el = document.getElementById(id);
    if (el && val) {
      el.value = val;
      el.classList.add('autofilled');
      setTimeout(() => el.classList.remove('autofilled'), 2600);
    }
  });
}

function handleScannedCode(rawCode, sourcePage) {
  const code = cleanStr(rawCode);
  if (!code) return false;
  playScanBeep();
  const q = code.toLowerCase();
  const exactJo = state.jos.find(j => j.job_order_no.toLowerCase() === q);
  if (sourcePage === 'hp') {
    stopCamera();
    if (exactJo) {
      tryOpenJoInHp(exactJo.job_order_no);
      return true;
    }
    const partial = state.jos.filter(j => !j.terkirim && (
      j.job_order_no.toLowerCase().includes(q) ||
      j.flight_no.toLowerCase().includes(q) ||
      (j.item_code || '').toLowerCase().includes(q)
    ));
    if (partial.length === 1) {
      tryOpenJoInHp(partial[0].job_order_no);
      return true;
    }
    state.hpSearchQuery = code;
    render();
    showToast(`JO/Flight terbaca: ${code} (${partial.length} JO cocok).`);
    return true;
  }
  if (sourcePage === 'papan') {
    state.boardQuery = code;
    render();
    if (exactJo) showJoDetailModal(exactJo.job_order_no);
    else showToast(`Filter Papan dari scan JO: ${code}`);
    return true;
  }
  if (sourcePage === 'lacak' || sourcePage === 'histori') {
    state.lacakQuery = code;
    render();
    if (exactJo) showJoDetailModal(exactJo.job_order_no);
    else showToast(`Hasil lacak dari scan JO: ${code}`);
    return true;
  }
  return false;
}

function openJoScanModal(targetPage) {
  stopCamera();
  openModal(`
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
      <h2 class="modal-title" style="margin:0">Scan Foto Kertas JO</h2>
      <button class="btn btn-sm" id="btnCloseScanModal">Tutup</button>
    </div>
    <div class="jo-meta">Arahkan kamera ke bagian atas kertas Job Order (Nomor JO &amp; Flight), lalu pastikan hasil pratinjau cocok sebelum membuka JO.</div>

    <div class="scan-choice-grid" style="grid-template-columns:1fr">
      <label class="scan-choice-card" for="modalScanPhotoInp" style="padding:18px 14px">
        <strong style="font-size:15px">📷 Foto Kertas JO (Kamera / Galeri)</strong>
        <span class="jo-meta">Buka kamera HP atau pilih foto kertas cetak JO</span>
        <input type="file" id="modalScanPhotoInp" accept="image/*" capture="environment" style="display:none">
      </label>
    </div>

    <div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap;align-items:center">
      <button class="btn btn-sm" id="btnModalLiveCam">Gunakan Live Kamera (Browser)</button>
      <span class="jo-meta">Jepret langsung tanpa keluar aplikasi</span>
    </div>

    <div id="modalJoCamWrap" style="display:none">
      <div class="jo-cam-wrap">
        <video id="modalLiveVideo" autoplay playsinline muted></video>
        <div class="jo-cam-hint">Posisikan bagian atas kertas JO (No. JO &amp; Flight) agar jelas &amp; terang</div>
      </div>
      <div style="display:flex;gap:8px;margin-top:8px">
        <button class="btn btn-primary" id="btnModalSnapOcr" style="flex:1">Jepret &amp; Baca Teks JO</button>
        <button class="btn" id="btnModalStopCam">Matikan Kamera</button>
      </div>
    </div>

    <div id="modalScanProg" class="ocr-progress" style="display:none">
      <div id="modalScanMsg" style="font-weight:700">Memproses...</div>
      <div class="ocr-bar"><div id="modalScanBar" style="width:10%"></div></div>
    </div>

    <div id="modalScanResult" style="display:none"></div>
  `);

  const setProg = (msg, pct) => {
    const box = document.getElementById('modalScanProg');
    const m = document.getElementById('modalScanMsg');
    const b = document.getElementById('modalScanBar');
    if (box) box.style.display = 'block';
    if (m) m.textContent = msg;
    if (b) b.style.width = Math.min(100, Math.max(5, pct || 10)) + '%';
  };

  const showScanOutcome = (extracted, rawText, modeLabel) => {
    const prog = document.getElementById('modalScanProg');
    if (prog) prog.style.display = 'none';
    const resBox = document.getElementById('modalScanResult');
    if (!resBox) return;

    const key = extracted.jo || extracted.flight || '';
    const exact = extracted.jo ? state.jos.find(j => j.job_order_no.toLowerCase() === extracted.jo.toLowerCase()) : null;
    const flMatches = !exact && extracted.flight
      ? state.jos.filter(j => j.flight_no.toLowerCase().includes(extracted.flight.toLowerCase()))
      : [];

    // v7 Anti-Nyelonong: selalu tampilkan pratinjau hasil scan sebelum membuka JO
    resBox.style.display = 'block';
    if (exact) {
      resBox.innerHTML = `
        <div class="scan-preview-box">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px">
            <strong>Pratinjau Hasil Scan (${esc(modeLabel)})</strong>
            <span class="badge b-ok">✓ JO Ditemukan</span>
          </div>
          <div style="font-size:15px;font-weight:800" class="tnum">${esc(exact.flight_no)} · ${esc(exact.job_order_no)}</div>
          <div style="font-size:13px;margin-top:3px">Customer: <b>${esc(exact.customer_name)}</b> · Qty: <b class="tnum">${fmtNum(exact.qty_produksi)} pcs</b></div>
          <div class="jo-meta" style="margin-top:2px">${esc(exact.item_name)} · Mesin: <b>${esc(exact.mesin)}</b></div>
          <div style="display:flex;gap:8px;margin-top:12px">
            <button class="btn" id="btnRescanExact" style="flex:1;min-height:42px">Cek Lagi / Scan Ulang</button>
            <button class="btn btn-primary" id="btnConfirmExactScan" style="flex:1;min-height:42px">Buka JO Ini</button>
          </div>
        </div>
      `;
      document.getElementById('btnRescanExact').onclick = () => { resBox.style.display = 'none'; resBox.innerHTML = ''; };
      document.getElementById('btnConfirmExactScan').onclick = () => {
        stopCamera();
        closeModal();
        handleScannedCode(exact.job_order_no, targetPage);
      };
      return;
    }

    resBox.innerHTML = `
      <div class="scan-result-card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px">
          <strong>Hasil Baca (${esc(modeLabel)})</strong>
          <span class="badge ${key ? 'b-warn' : 'b-err'}">${key ? 'Perlu Cek' : 'Belum Cocok'}</span>
        </div>
        <div>No. JO: <strong class="tnum">${esc(extracted.jo || '-')}</strong> · Flight: <strong class="tnum">${esc(extracted.flight || '-')}</strong></div>
        <div>Customer: <b>${esc(extracted.cust || '-')}</b> · Qty: <b class="tnum">${extracted.qty ? fmtNum(extracted.qty) + ' pcs' : '-'}</b></div>
        ${extracted.spec ? `<div class="jo-meta" style="margin-top:3px">${esc(extracted.spec)}</div>` : ''}
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
          ${key ? `<button class="btn btn-sm btn-primary" id="btnApplyScanSearch">Cari "${esc(key)}" di Layar Ini${flMatches.length ? ` (${flMatches.length} JO)` : ''}</button>` : ''}
          ${(extracted.jo || extracted.flight) && targetPage !== 'hp' && ['master','ppic'].includes(state.role) ? `<button class="btn btn-sm" id="btnSendScanToInput">Masukkan ke Form Input JO</button>` : ''}
        </div>
        ${rawText ? `<details style="margin-top:8px"><summary class="jo-meta" style="cursor:pointer">Lihat teks mentah hasil baca</summary><div class="raw-ocr-box">${esc(rawText)}</div></details>` : ''}
      </div>
    `;

    const bSearch = document.getElementById('btnApplyScanSearch');
    if (bSearch) bSearch.onclick = () => {
      stopCamera();
      closeModal();
      handleScannedCode(key, targetPage);
    };
    const bInput = document.getElementById('btnSendScanToInput');
    if (bInput) bInput.onclick = () => {
      stopCamera();
      closeModal();
      state.inputDraft = { ...(state.inputDraft || {}), ...Object.fromEntries(Object.entries(extracted).filter(([k, v]) => v && k !== 'foundFields')) };
      state.page = 'input';
      render();
      applyDraftToManualForm(state.inputDraft);
      showToast('Hasil scan dimasukkan ke Form Input JO — silakan cek lalu simpan.');
    };
  };

  document.getElementById('btnCloseScanModal').onclick = () => { stopCamera(); closeModal(); };

  document.getElementById('modalScanPhotoInp').onchange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const res = await scanJoImageDataUrl(reader.result, file.name, setProg);
        showScanOutcome(res.extracted, res.text, 'Foto Kertas OCR');
      } catch (err) {
        setProg('Gagal membaca foto: ' + err.message, 100);
      }
    };
    reader.readAsDataURL(file);
  };

  document.getElementById('btnModalLiveCam').onclick = async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showToast('Browser tidak mendukung live kamera — gunakan tombol Foto Kertas JO di atas.');
      return;
    }
    try {
      stopCamera();
      camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1600 } }, audio: false });
      const wrap = document.getElementById('modalJoCamWrap');
      const vid = document.getElementById('modalLiveVideo');
      if (wrap && vid) {
        wrap.style.display = 'block';
        vid.srcObject = camStream;
        await vid.play();
      }
    } catch (err) {
      showToast('Izin kamera ditolak / belum HTTPS — gunakan tombol Foto Kertas JO di atas.');
    }
  };

  document.getElementById('btnModalStopCam').onclick = () => {
    stopCamera();
    const wrap = document.getElementById('modalJoCamWrap');
    if (wrap) wrap.style.display = 'none';
  };

  document.getElementById('btnModalSnapOcr').onclick = async () => {
    const vid = document.getElementById('modalLiveVideo');
    if (!vid || !vid.videoWidth) { showToast('Kamera belum siap.'); return; }
    const c = document.createElement('canvas');
    c.width = vid.videoWidth;
    c.height = vid.videoHeight;
    c.getContext('2d').drawImage(vid, 0, 0);
    const dataUrl = c.toDataURL('image/png');
    stopCamera();
    const wrap = document.getElementById('modalJoCamWrap');
    if (wrap) wrap.style.display = 'none';
    try {
      const res = await scanJoImageDataUrl(dataUrl, 'kamera-jo.png', setProg);
      showScanOutcome(res.extracted, res.text, 'Jepret Kamera OCR');
    } catch (err) {
      setProg('OCR gagal: ' + err.message, 100);
    }
  };
}
