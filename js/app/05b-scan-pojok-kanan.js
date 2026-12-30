'use strict';

// ============================================================
// 05B. SCAN FOTO JO — KHUSUS POJOK KANAN ATAS TEMPLATE PT BAL
//      - Tanpa emoji: menggunakan ikon SVG bersih
//      - Hanya mengambil Flight Number (besar) & No. JO
//      - Live Kamera (kotak bidik merah) & Foto Langsung/Galeri
// ============================================================

(function initScanPojokKanan() {
  // Parameter area potong pojok kanan atas kertas JO (bisa disesuaikan jika template berubah)
  const CROP_TOP_RIGHT = {
    xRatio: 0.48,
    yRatio: 0.00,
    wRatio: 0.52,
    hRatio: 0.34
  };

  // Kumpulan ikon SVG bersih (tanpa emoji)
  const ico = (inner, size = 20) =>
    `<svg class="v8-ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;

  const ICO = {
    scan:   ico('<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M7 12h10"/>', 20),
    camera: ico('<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>', 22),
    photo:  ico('<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/>', 22),
    check:  ico('<path d="M20 6L9 17l-5-5"/>', 18),
    arrow:  ico('<line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/>', 16)
  };

  function bersihkanTeksOcr(raw) {
    return String(raw || '')
      .replace(/[|\[\]{}()]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  // Ekstrak HANYA Flight Number & No. JO
  function extractFlightAndJoOnly(rawText) {
    const txt = bersihkanTeksOcr(rawText).toUpperCase();

    let jo = '';
    const joMatch = txt.match(/(?:J|3|1)[O0QD]\s*[-:]?\s*(2\d{10,18})/)
      || txt.match(/\bJ[O0]\s*(\d{8,18})\b/);
    if (joMatch) jo = 'JO' + joMatch[1].replace(/\D/g, '');

    let flight = '';
    const flMatch = txt.match(/\b([A-Z0-9]{2,6})\s*[\/\\I1]\s*(\d{3,6})\b/);
    if (flMatch) {
      const left = flMatch[1].replace(/0(?=[A-Z]{2})/g, 'O');
      const right = flMatch[2];
      if (!/^\d{1,2}$/.test(left)) flight = `${left}/${right}`;
    }

    const digitTokens = (txt.match(/\b\d{4,6}\b/g) || []).filter(n => !/^202\d$/.test(n));
    return { jo, flight, digitTokens, raw: txt };
  }

  function matchJosFromScan(parsed) {
    const all = Array.isArray(state.jos) ? state.jos : [];
    const active = all.filter(j => !j.terkirim);
    const pool = active.length ? active : all;

    if (parsed.jo) {
      const exact = pool.find(j => String(j.job_order_no || '').toUpperCase() === parsed.jo);
      if (exact) return { exact, list: [exact], matchedBy: 'No. JO' };

      const tail6 = parsed.jo.slice(-6);
      const tailHits = pool.filter(j => String(j.job_order_no || '').toUpperCase().endsWith(tail6));
      if (tailHits.length === 1) return { exact: tailHits[0], list: tailHits, matchedBy: 'Ekor No. JO' };
      if (tailHits.length > 1) return { exact: null, list: tailHits.slice(0, 8), matchedBy: 'Ekor No. JO' };
    }

    if (parsed.flight) {
      const fClean = parsed.flight.replace(/\s+/g, '').toUpperCase();
      const flHits = pool.filter(j => String(j.flight_no || '').replace(/\s+/g, '').toUpperCase() === fClean);
      if (flHits.length === 1) return { exact: flHits[0], list: flHits, matchedBy: 'Flight Number' };
      if (flHits.length > 1) return { exact: null, list: flHits.slice(0, 8), matchedBy: 'Flight Number' };

      const flTail = fClean.split('/')[1];
      if (flTail && flTail.length >= 3) {
        const subHits = pool.filter(j => String(j.flight_no || '').includes('/' + flTail));
        if (subHits.length) return { exact: subHits.length === 1 ? subHits[0] : null, list: subHits.slice(0, 8), matchedBy: 'Angka Flight' };
      }
    }

    if (parsed.digitTokens && parsed.digitTokens.length) {
      const tokHits = pool.filter(j => {
        const hay = `${j.flight_no || ''} ${j.job_order_no || ''}`;
        return parsed.digitTokens.some(t => hay.includes(t));
      });
      if (tokHits.length) return { exact: tokHits.length === 1 ? tokHits[0] : null, list: tokHits.slice(0, 8), matchedBy: 'Angka Terbaca' };
    }

    return { exact: null, list: [], matchedBy: '' };
  }

  function buatKanvasTajam(img, cropBox) {
    const sx = cropBox ? Math.round(img.width * cropBox.xRatio) : 0;
    const sy = cropBox ? Math.round(img.height * cropBox.yRatio) : 0;
    const sw = cropBox ? Math.round(img.width * cropBox.wRatio) : img.width;
    const sh = cropBox ? Math.round(img.height * cropBox.hRatio) : img.height;

    const scale = Math.min(2.2, Math.max(1.2, 1100 / Math.max(sw, 1)));
    const cw = Math.round(sw * scale);
    const ch = Math.round(sh * scale);

    const c = document.createElement('canvas');
    c.width = cw;
    c.height = ch;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, cw, ch);

    const imgData = ctx.getImageData(0, 0, cw, ch);
    const d = imgData.data;
    for (let i = 0; i < d.length; i += 4) {
      const gray = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      const boosted = gray > 158 ? 255 : (gray < 105 ? 0 : Math.round((gray - 105) * (255 / 53)));
      d[i] = d[i + 1] = d[i + 2] = boosted;
    }
    ctx.putImageData(imgData, 0, 0);
    return c.toDataURL('image/png');
  }

  function loadImageFromUrl(url) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Gambar gagal dimuat.'));
      img.src = url;
    });
  }

  async function scanPojokKananOcr(imgDataUrl, onProgress, isAlreadyCropped = false) {
    if (onProgress) onProgress('Menyiapkan pembaca foto...', 15);
    const Tess = await ensureTesseract();
    const img = await loadImageFromUrl(imgDataUrl);

    const isFullPaper = !isAlreadyCropped && (img.height > img.width * 1.15);
    let combinedRaw = '';
    let parsed = { jo: '', flight: '', digitTokens: [], raw: '' };

    if (isFullPaper) {
      if (onProgress) onProgress('Membaca pojok kanan atas kertas JO...', 45);
      const cropUrl = buatKanvasTajam(img, CROP_TOP_RIGHT);
      const res1 = await Tess.recognize(cropUrl, 'eng');
      combinedRaw = (res1 && res1.data && res1.data.text) ? res1.data.text : '';
      parsed = extractFlightAndJoOnly(combinedRaw);
    }

    if (!parsed.jo && !parsed.flight) {
      if (onProgress) onProgress('Membaca Flight Number & No. JO...', 78);
      const fullUrl = buatKanvasTajam(img, null);
      const res2 = await Tess.recognize(fullUrl, 'eng');
      const txt2 = (res2 && res2.data && res2.data.text) ? res2.data.text : '';
      combinedRaw = combinedRaw ? (combinedRaw + '\n' + txt2) : txt2;
      parsed = extractFlightAndJoOnly(combinedRaw);
    }

    if (onProgress) onProgress('Selesai membaca foto.', 100);
    return { parsed, rawText: combinedRaw };
  }

  window.openJoScanModal = function openJoScanModalV8(targetPage, onPickedCallback) {
    if (typeof stopCamera === 'function') stopCamera();

    openModal(`
      <div class="v8-scan-modal">
        <div class="v8-scan-head">
          <div>
            <h2 class="modal-title v8-title-row" style="margin:0;color:#B50E1B">
              ${ICO.scan}
              <span>Scan Foto JO</span>
            </h2>
            <div class="v8-scan-sub">Foto <strong>pojok kanan atas</strong> kertas JO (Flight Number &amp; No. JO)</div>
          </div>
          <button type="button" class="btn btn-sm" id="v8ScanClose">Tutup</button>
        </div>

        <div class="v8-scan-guide">
          <div class="v8-guide-paper">
            <span>Kertas JO</span>
            <div class="v8-guide-redbox">
              <strong>FLIGHT NO.</strong>
              <small>NO. JO</small>
            </div>
          </div>
          <div class="v8-guide-txt">
            <strong>Panduan Foto:</strong><br>
            Arahkan ke <strong>kotak merah di pojok kanan atas</strong> kertas JO, atau foto 1 lembar penuh dengan cahaya terang.
          </div>
        </div>

        <div class="v8-scan-actions">
          <button type="button" class="v8-big-btn is-red" id="v8BtnLiveCam">
            <span class="v8-btn-ico-badge is-light">${ICO.camera}</span>
            <span class="v8-btn-txt">
              <strong>Buka Kamera Langsung</strong>
              <small>Ada kotak merah pembidik pojok kanan atas</small>
            </span>
          </button>
          <label class="v8-big-btn is-white" for="v8FilePhoto">
            <span class="v8-btn-ico-badge is-soft">${ICO.photo}</span>
            <span class="v8-btn-txt">
              <strong>Ambil Foto / Pilih Galeri</strong>
              <small>Pakai kamera bawaan HP (hasil lebih tajam)</small>
            </span>
            <input type="file" id="v8FilePhoto" accept="image/*" capture="environment" style="display:none">
          </label>
        </div>

        <div id="v8LiveWrap" class="v8-live-wrap" style="display:none">
          <div class="v8-live-box">
            <video id="v8LiveVideo" autoplay playsinline muted></video>
            <div class="v8-red-reticle">
              <span>Paskan Flight Number &amp; No. JO di kotak merah ini</span>
            </div>
          </div>
          <div class="v8-live-btns">
            <button type="button" class="v8-big-btn is-red is-center" id="v8BtnSnap">
              ${ICO.camera}
              <span>JEPRET SEKARANG</span>
            </button>
            <button type="button" class="btn" id="v8BtnStopCam" style="min-height:50px">Batal</button>
          </div>
        </div>

        <div id="v8ProgBox" class="ocr-progress" style="display:none">
          <div id="v8ProgMsg" style="font-weight:800;font-size:14px">Membaca foto...</div>
          <div class="ocr-bar"><div id="v8ProgBar" style="width:15%"></div></div>
        </div>

        <div id="v8PreviewRow" style="display:none" class="v8-prev-row">
          <img id="v8PreviewImg" alt="Foto JO">
        </div>

        <div id="v8ResultBox" style="display:none"></div>
      </div>
    `);

    const closeAll = () => {
      if (typeof stopCamera === 'function') stopCamera();
      closeModal();
    };
    document.getElementById('v8ScanClose').onclick = closeAll;

    const progBox = document.getElementById('v8ProgBox');
    const progMsg = document.getElementById('v8ProgMsg');
    const progBar = document.getElementById('v8ProgBar');
    const prevRow = document.getElementById('v8PreviewRow');
    const prevImg = document.getElementById('v8PreviewImg');
    const resBox  = document.getElementById('v8ResultBox');

    const setProg = (msg, pct) => {
      progBox.style.display = 'block';
      progMsg.textContent = msg;
      progBar.style.width = `${Math.min(100, Math.max(8, pct || 15))}%`;
    };

    const pilihJo = joNo => {
      closeAll();
      if (typeof onPickedCallback === 'function') {
        if (typeof playScanBeep === 'function') playScanBeep();
        onPickedCallback(joNo);
      } else if (typeof handleScannedCode === 'function') {
        // handleScannedCode() sudah memanggil playScanBeep() sendiri di baris awal
        handleScannedCode(joNo, targetPage || 'hp');
      }
    };

    const tampilkanHasil = (parsed) => {
      progBox.style.display = 'none';
      resBox.style.display = 'block';

      const found = matchJosFromScan(parsed);

      if (found.list.length) {
        resBox.innerHTML = `
          <div class="v8-res-ok">
            <div class="v8-res-head">
              <strong class="v8-title-row">${ICO.check} <span>JO Ditemukan (${esc(found.matchedBy)})</span></strong>
              <span class="badge b-ok">${found.list.length} JO cocok</span>
            </div>
            <div class="v8-res-sub">
              Terbaca: Flight <b>${esc(parsed.flight || '-')}</b> · JO <b>${esc(parsed.jo || '-')}</b>
            </div>
            <div class="v8-res-list">
              ${found.list.map(j => `
                <button type="button" class="v8-pick-card" data-v8-pick="${esc(j.job_order_no)}">
                  <div class="v8-pick-fl">${esc(j.flight_no || '-')}</div>
                  <div class="v8-pick-jo tnum">${esc(j.job_order_no)}</div>
                  <div class="v8-pick-meta">${esc(j.customer_name || '-')} · <b>${fmtNum(j.qty_produksi)} pcs</b> · ${esc(j.mesin || j.area || '-')}</div>
                  <span class="v8-pick-cta v8-title-row"><span>BUKA JO INI</span> ${ICO.arrow}</span>
                </button>
              `).join('')}
            </div>
          </div>`;

        resBox.querySelectorAll('[data-v8-pick]').forEach(b => {
          b.onclick = () => pilihJo(b.dataset.v8Pick);
        });
        return;
      }

      resBox.innerHTML = `
        <div class="v8-res-warn">
          <strong>Nomor belum terbaca jelas dari foto</strong>
          <div style="font-size:13px;margin:4px 0 8px">
            Terbaca: Flight <b>${esc(parsed.flight || '-')}</b> · JO <b>${esc(parsed.jo || '-')}</b>.<br>
            Ketik <b>4 angka terakhir</b> Flight atau No. JO dari foto di atas:
          </div>
          <div style="display:flex;gap:8px">
            <input type="search" id="v8ManualTail" class="v8-big-inp" inputmode="numeric" placeholder="Contoh: 0640">
            <button type="button" class="btn btn-primary" id="v8ManualGo" style="min-height:48px">Cari</button>
          </div>
          <div id="v8ManualHits" style="margin-top:8px"></div>
        </div>`;

      const inpM = document.getElementById('v8ManualTail');
      const boxM = document.getElementById('v8ManualHits');
      const cariManual = () => {
        const q = (inpM.value || '').trim().toLowerCase();
        if (!q) { boxM.innerHTML = ''; return; }
        const hits = (state.jos || []).filter(j => !j.terkirim && (
          String(j.flight_no || '').toLowerCase().includes(q) ||
          String(j.job_order_no || '').toLowerCase().includes(q)
        )).slice(0, 6);
        boxM.innerHTML = hits.length
          ? hits.map(j => `
              <button type="button" class="v8-pick-card" data-v8-pick="${esc(j.job_order_no)}" style="margin-top:6px">
                <div class="v8-pick-fl">${esc(j.flight_no || '-')}</div>
                <div class="v8-pick-jo tnum">${esc(j.job_order_no)}</div>
                <div class="v8-pick-meta">${esc(j.customer_name || '-')} · ${fmtNum(j.qty_produksi)} pcs</div>
                <span class="v8-pick-cta v8-title-row"><span>BUKA JO INI</span> ${ICO.arrow}</span>
              </button>`).join('')
          : `<div style="font-size:13px;color:#991B1B;margin-top:6px">Tidak ada JO aktif yang cocok dengan "${esc(q)}".</div>`;
        boxM.querySelectorAll('[data-v8-pick]').forEach(b => {
          b.onclick = () => pilihJo(b.dataset.v8Pick);
        });
      };
      inpM.oninput = cariManual;
      document.getElementById('v8ManualGo').onclick = cariManual;
      inpM.focus();
    };

    const prosesDataUrl = async (dataUrl, alreadyCropped) => {
      prevImg.src = dataUrl;
      prevRow.style.display = 'block';
      resBox.style.display = 'none';
      try {
        const { parsed } = await scanPojokKananOcr(dataUrl, setProg, alreadyCropped);
        tampilkanHasil(parsed);
      } catch (err) {
        progBox.style.display = 'none';
        tampilkanHasil({ jo: '', flight: '', digitTokens: [], raw: '' });
        if (typeof showToast === 'function') showToast('Gagal OCR: ' + err.message);
      }
    };

    document.getElementById('v8FilePhoto').onchange = e => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      const r = new FileReader();
      r.onload = () => prosesDataUrl(r.result, false);
      r.readAsDataURL(f);
    };

    const liveWrap = document.getElementById('v8LiveWrap');
    const liveVid  = document.getElementById('v8LiveVideo');

    document.getElementById('v8BtnLiveCam').onclick = async () => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        if (typeof showToast === 'function') showToast('Gunakan tombol "Ambil Foto / Pilih Galeri" di bawah.');
        return;
      }
      try {
        if (typeof stopCamera === 'function') stopCamera();
        camStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1600 } },
          audio: false
        });
        liveWrap.style.display = 'block';
        liveVid.srcObject = camStream;
        await liveVid.play();
      } catch (err) {
        if (typeof showToast === 'function') showToast('Kamera belum diizinkan — gunakan tombol Ambil Foto.');
      }
    };

    document.getElementById('v8BtnStopCam').onclick = () => {
      if (typeof stopCamera === 'function') stopCamera();
      liveWrap.style.display = 'none';
    };

    document.getElementById('v8BtnSnap').onclick = () => {
      if (!liveVid || !liveVid.videoWidth) return;
      const vw = liveVid.videoWidth;
      const vh = liveVid.videoHeight;
      const sx = Math.round(vw * 0.08);
      const sy = Math.round(vh * 0.16);
      const sw = Math.round(vw * 0.84);
      const sh = Math.round(vh * 0.42);

      const c = document.createElement('canvas');
      c.width = sw;
      c.height = sh;
      c.getContext('2d').drawImage(liveVid, sx, sy, sw, sh, 0, 0, sw, sh);
      const dataUrl = c.toDataURL('image/png');

      if (typeof stopCamera === 'function') stopCamera();
      liveWrap.style.display = 'none';
      prosesDataUrl(dataUrl, true);
    };
  };

  window.PTBAL_SCAN = { extractFlightAndJoOnly, matchJosFromScan };
})();