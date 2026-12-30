'use strict';

// ============================================================
// 15C. PENGATURAN MESIN, ISI TINTA, ATUR JO KE MESIN,
//      DAN SIAPKAN SEMUA JO (KECUALI NOMOR TERTENTU)
// ============================================================

(function initTintaAturMesin() {
  const PP = window.PP;
  const E = s => PP.safeEsc(s);
  const cariJo = no => state.jos.find(x => x.job_order_no === no);
  const bolehAtur = () => ['master', 'ppic'].includes(state.role);
  const selesai = (pesan, undo) => { PP.tutupDialog(); saveState(); render(); showToast(pesan, undo); };

  // Database belum diperbarui: jangan biarkan orang mengisi data yang tidak akan tersimpan
  PP.skemaSiap = function skemaSiap() {
    const c = window.PTBAL_CLOUD;
    return !c || !c.isOnline() || !c.punyaTinta || c.punyaTinta();
  };
  const TEKS_SKEMA = 'Database belum diperbarui. Minta tim IT menjalankan database/05_tinta_status_mesin.sql di Supabase.';
  const cekSkema = () => { if (PP.skemaSiap()) return true; showToast(TEKS_SKEMA); return false; };

  // ---- 1. PENGATURAN MESIN ----
  PP.bukaPengaturanMesin = function bukaPengaturanMesin(areaAwal) {
    const edit = bolehAtur() && PP.skemaSiap();
    const mesin = PP.daftarMesin();
    const areas = [...new Set(mesin.map(m => m.area))];
    const buka = areas.includes(areaAwal) ? areaAwal : 'Flexo';
    const dis = edit ? '' : 'disabled';

    const baris = m => {
      const kat = PP.kategoriTinta(m.tinta);
      const tertahan = PP.joBerhentiKarenaMesin(m.id).length;
      return `
        <div class="am-row" data-am="${E(m.id)}">
          <strong class="am-nama">${E(m.id)}</strong>
          ${PP.TINTA_AREAS.includes(m.area) ? `
            <select class="pp-select" data-am-tinta ${dis} aria-label="Tinta ${E(m.id)}">
              ${[['BELUM','Tinta belum diatur'],['HITAM','Tinta hitam'],['PUTIH','Tinta putih'],['LAIN','Warna lainnya']].map(([k, l]) => `<option value="${k}" ${k === kat ? 'selected' : ''}>${l}</option>`).join('')}
            </select>
            <input class="pp-input" data-am-warna ${dis} placeholder="Nama warna" aria-label="Nama warna ${E(m.id)}" value="${kat === 'LAIN' && m.tinta !== 'Warna Lain' ? E(m.tinta) : ''}" ${kat === 'LAIN' ? '' : 'hidden'}>` : ''}
          <select class="pp-select" data-am-status ${dis} aria-label="Status ${E(m.id)}">
            ${m.status === 'KENDALA' ? `<option value="KENDALA" selected>${E(m.label)}</option>` : ''}
            ${['AKTIF', 'STANDBY', 'PERBAIKAN'].map(k => `<option value="${k}" ${k === m.status ? 'selected' : ''}>${E(PP.STATUS_MESIN[k].label)}</option>`).join('')}
          </select>
          ${m.kendala ? `<div class="am-ket">Kendala: ${E(m.kendala)}${m.kendalaOleh ? ` (${E(m.kendalaOleh)}, ${E(m.kendalaWaktu)})` : ''}</div>` : ''}
          ${tertahan ? `<label class="am-ket" data-am-lanjut hidden><input type="checkbox" checked> Lanjutkan juga ${tertahan} JO yang berhenti karena mesin ini</label>` : ''}
        </div>`;
    };

    const d = PP.bukaDialog(`
      <h2 class="pp-dialog-title">Pengaturan Mesin</h2>
      ${bolehAtur() && !edit ? `<div class="tn-info is-err">${E(TEKS_SKEMA)}</div>` : ''}
      <div class="pp-chips" style="margin:10px 0">${areas.map(a => `<button type="button" class="pp-chip ${a === buka ? 'active' : ''}" data-am-area="${E(a)}">${E(a)}</button>`).join('')}</div>
      ${areas.map(a => `<div class="am-list" data-am-list="${E(a)}" ${a === buka ? '' : 'hidden'}>${mesin.filter(m => m.area === a).map(baris).join('')}</div>`).join('')}
      <div class="pp-dialog-btns">
        <button type="button" class="pp-dialog-btn" data-no>${edit ? 'Batal' : 'Tutup'}</button>
        ${edit ? '<button type="button" class="pp-dialog-btn is-main" data-ok>Simpan</button>' : ''}
      </div>`);
    d.firstElementChild.classList.add('is-lebar');
    d.querySelectorAll('[data-am-area]').forEach(b => b.onclick = () => {
      d.querySelectorAll('[data-am-area]').forEach(x => x.classList.toggle('active', x === b));
      d.querySelectorAll('[data-am-list]').forEach(x => { x.hidden = x.dataset.amList !== b.dataset.amArea; });
    });
    d.querySelectorAll('.am-row').forEach(row => {
      const t = row.querySelector('[data-am-tinta]'), w = row.querySelector('[data-am-warna]');
      const s = row.querySelector('[data-am-status]'), l = row.querySelector('[data-am-lanjut]');
      if (t) t.onchange = () => { w.hidden = t.value !== 'LAIN'; if (!w.hidden) w.focus(); };
      if (l) s.onchange = () => { l.hidden = s.value !== 'AKTIF'; };
    });
    d.querySelector('[data-no]').onclick = PP.tutupDialog;
    const ok = d.querySelector('[data-ok]');
    if (ok) ok.onclick = () => {
      let n = 0, lanjut = 0;
      d.querySelectorAll('.am-row').forEach(row => {
        const id = row.dataset.am, awal = mesin.find(m => m.id === id), kini = PP.infoMesin(id);
        const t = row.querySelector('[data-am-tinta]'), w = row.querySelector('[data-am-warna]');
        const tinta = !t ? awal.tinta : t.value === 'HITAM' ? 'Hitam' : t.value === 'PUTIH' ? 'Putih'
          : t.value === 'LAIN' ? (PP.normTinta(w.value) || 'Warna Lain') : '';
        const status = row.querySelector('[data-am-status]').value;
        const patch = {}, ket = [];
        // Bandingkan dengan isi saat dialog dibuka: yang tidak disentuh tidak ikut ditimpa
        if (tinta !== awal.tinta) { patch.tinta = tinta; ket.push(`tinta ${awal.tinta || 'kosong'} → ${tinta || 'kosong'}`); }
        if (status !== awal.status) {
          patch.status = status;
          ket.push(`status ${kini.label} → ${PP.STATUS_MESIN[status].label}`);
          if (status === 'AKTIF') Object.assign(patch, { kendala: '', kendalaOleh: '', kendalaWaktu: '' });
        }
        if (!ket.length) return;
        PP.ubahMesin(id, patch);
        n++;
        addLog('PENGATURAN MESIN', '-', `${id}: ${ket.join(', ')}`);
        if (patch.status && status !== 'AKTIF') PP.hentikanJoDiMesin(id, `Mesin ${id} ${PP.STATUS_MESIN[status].label}`);
        const l = row.querySelector('[data-am-lanjut] input');
        if (patch.status === 'AKTIF' && l && l.checked) PP.joBerhentiKarenaMesin(id).forEach(j => {
          PP.lanjutkanStep(j.steps[PP.getCurStepIdx(j)]);
          addLog('LANJUT PROSES', j.job_order_no, `${id} aktif kembali`);
          lanjut++;
        });
      });
      if (!n) { PP.tutupDialog(); return; }
      selesai(`${n} mesin diperbarui.${lanjut ? ` ${lanjut} JO dilanjutkan.` : ''}`);
    };
  };

  // ---- 2. ISI TINTA PADA JO ----
  PP.isiTinta = function isiTinta(joNos, warna) {
    if (!cekSkema()) { render(); return; }
    const t = PP.normTinta(warna);
    captureUndo();
    let n = 0, beda = 0;
    joNos.map(cariJo).filter(j => j && PP.pakaiTinta(j)).forEach(j => {
      const saatIni = PP.tintaJo(j);
      if (saatIni === t && (t || String(j.tinta || '').trim() === '-')) return;
      // Jika sengaja dikosongkan padahal nama item mengandung warna, simpan '-' agar tidak otomatis terisi lagi
      j.tinta = t || (PP.deteksiTintaDariItem(j) ? '-' : '');
      n++;
      const m = PP.infoMesin(PP.idMesinJo(j));
      if (t && m.tinta && !PP.tintaCocok(t, m.tinta)) beda++;
      addLog('ISI TINTA', j.job_order_no, t || 'tidak ada tinta');
    });
    selesai(`Tinta ${n} JO: ${t || 'tidak ada tinta'}.${beda ? ` ${beda} JO masih di mesin dengan tinta lain, atur ulang mesinnya.` : ''}`, true);
  };

  PP.bukaIsiTinta = function bukaIsiTinta(joNos, awal = 'HITAM') {
    const pakai = joNos.filter(no => { const j = cariJo(no); return j && PP.pakaiTinta(j); });
    if (!pakai.length) { showToast('JO yang dipilih tidak memakai tinta.'); return; }
    const d = PP.bukaDialog(`
      <h2 class="pp-dialog-title">Warna tinta untuk ${pakai.length} JO</h2>
      <div class="pp-chips" style="margin:12px 0">
        ${[['HITAM', 'Hitam'], ['PUTIH', 'Putih'], ['LAIN', 'Warna lainnya']].map(([k, l]) => `<button type="button" class="pp-chip ${k === awal ? 'active' : ''}" data-tn="${k}">${l}</button>`).join('')}
      </div>
      <input class="pp-dialog-inp" id="tnNama" placeholder="Nama warna, mis. Merah" aria-label="Nama warna" ${awal === 'LAIN' ? '' : 'hidden'}>
      <div class="pp-dialog-err" id="tnErr" role="alert"></div>
      <div class="pp-dialog-btns">
        <button type="button" class="pp-dialog-btn" data-no>Batal</button>
        <button type="button" class="pp-dialog-btn is-main" data-ok>Simpan</button>
      </div>`);
    let pilih = awal;
    const inp = d.querySelector('#tnNama');
    if (awal === 'LAIN') inp.focus();
    d.querySelectorAll('[data-tn]').forEach(b => b.onclick = () => {
      pilih = b.dataset.tn;
      d.querySelectorAll('[data-tn]').forEach(x => x.classList.toggle('active', x === b));
      inp.hidden = pilih !== 'LAIN';
      if (!inp.hidden) inp.focus();
    });
    d.querySelector('[data-no]').onclick = () => { PP.tutupDialog(); render(); };
    d.querySelector('[data-ok]').onclick = () => {
      if (pilih === 'LAIN' && !inp.value.trim()) { d.querySelector('#tnErr').textContent = 'Nama warna wajib diisi.'; return; }
      PP.isiTinta(pakai, pilih === 'HITAM' ? 'Hitam' : pilih === 'PUTIH' ? 'Putih' : inp.value);
    };
  };

  // ---- 3. ATUR JO KE MESIN (AKTIF + TINTA SAMA) ----
  const areaAntrean = j => /dtf/i.test(`${j.area || ''} ${j.mesin || ''}`) ? 'DTF' : PP.detectArea(j);
  const sedangJalan = j => (j.steps || []).some(s => s.divisi === 'Produksi' && s.status === 'DIKERJAKAN');

  // Mesin yang boleh menerima satu JO
  PP.mesinCocok = function mesinCocok(jo, area) {
    return PP.daftarMesin().filter(m => m.area === area && m.aktif &&
      (!PP.TINTA_AREAS.includes(area) || PP.tintaCocok(PP.tintaJo(jo), m.tinta)));
  };

  // Bagi rata: JO paling mendesak dulu, masuk ke mesin dengan jam kerja paling sedikit
  PP.bagiRataMesin = function bagiRataMesin(jos, areaDari) {
    const beban = {};
    const ikut = new Set(jos.map(j => j.job_order_no));
    state.jos.forEach(j => {
      if (j.terkirim || ikut.has(j.job_order_no) || !(j.steps || []).some(s => s.divisi === 'Produksi' && s.status !== 'SELESAI')) return;
      const id = PP.idMesinJo(j);
      beban[id] = (beban[id] || 0) + PP.hitungDurasiJo(j).jam;
    });
    const hasil = {};
    jos.slice().sort((a, b) => PP.safePrio(a).localeCompare(PP.safePrio(b)) || String(a.delivery_date || '').localeCompare(String(b.delivery_date || '')))
      .forEach(j => {
        const m = PP.mesinCocok(j, areaDari(j)).sort((a, b) => (beban[a.id] || 0) - (beban[b.id] || 0))[0];
        if (!m) return;
        hasil[j.job_order_no] = m.id;
        beban[m.id] = (beban[m.id] || 0) + PP.hitungDurasiJo(j, m.area).jam;
      });
    return hasil;
  };

  PP.bukaAturKeMesin = function bukaAturKeMesin(joNos) {
    const jos = joNos.map(cariJo).filter(Boolean);
    const areas = [...new Set(PP.daftarMesin().map(m => m.area))].filter(a => a !== 'Hot Cut & Fold' && a !== 'Ultra Sonic');
    let tujuan = '';
    const d = PP.bukaDialog('');
    d.firstElementChild.classList.add('is-lebar');

    const gambar = () => {
      const areaDari = j => tujuan || areaAntrean(j);
      const bisa = jos.filter(j => !sedangJalan(j));
      const usul = PP.bagiRataMesin(bisa, areaDari);
      d.firstElementChild.innerHTML = `
        <h2 class="pp-dialog-title">Atur ${jos.length} JO ke mesin</h2>
        <div class="pp-dialog-sub">Pilihan hanya mesin aktif dengan tinta yang sama. Sistem sudah membagi rata, ubah bila perlu.</div>
        <label class="pp-dialog-lbl" for="akArea">Area tujuan</label>
        <select id="akArea" class="pp-dialog-inp">
          <option value="">Sesuai rute tiap JO</option>
          ${areas.map(a => `<option ${a === tujuan ? 'selected' : ''}>${E(a)}</option>`).join('')}
        </select>
        <div class="am-list" style="margin-top:12px">
          ${jos.map(j => {
            const area = areaDari(j), cocok = PP.mesinCocok(j, area), pakai = PP.TINTA_AREAS.includes(area);
            const tj = PP.tintaJo(j);
            const sebab = sedangJalan(j) ? 'Sedang dikerjakan, tidak bisa dipindah'
              : pakai && !tj ? 'Tidak ada tinta (tidak terdeteksi di nama item)'
              : !cocok.length ? (pakai ? `Tidak ada mesin ${area} aktif dengan tinta ${tj}` : `Tidak ada mesin ${area} yang aktif`) : '';
            return `<div class="am-row">
              <div class="am-nama"><strong class="pp-tnum">${E(j.job_order_no)}</strong><div class="am-kecil">${E(j.flight_no || '-')} · kini ${E(PP.idMesinJo(j))}</div></div>
              ${pakai ? PP.tintaBadge(tj) : ''}
              ${sebab ? `<span class="tn-warn" style="flex:1">${E(sebab)}</span>` : `
                <select class="pp-select" data-ak-jo="${E(j.job_order_no)}" aria-label="Mesin ${E(j.job_order_no)}">
                  ${cocok.map(m => `<option ${usul[j.job_order_no] === m.id ? 'selected' : ''}>${E(m.id)}</option>`).join('')}
                </select>`}
            </div>`;
          }).join('')}
        </div>
        <div class="pp-dialog-btns">
          <button type="button" class="pp-dialog-btn" data-no>Batal</button>
          <button type="button" class="pp-dialog-btn is-main" data-ok ${Object.keys(usul).length ? '' : 'disabled'}>Masukkan ke Mesin</button>
        </div>`;
      d.querySelector('#akArea').onchange = e => { tujuan = e.target.value; gambar(); };
      d.querySelector('[data-no]').onclick = PP.tutupDialog;
      d.querySelector('[data-ok]').onclick = () => {
        const pilihan = [...d.querySelectorAll('[data-ak-jo]')].map(s => [cariJo(s.dataset.akJo), s.value]);
        captureUndo();
        let n = 0, lewat = 0;
        pilihan.forEach(([j, id]) => {
          // Cek ulang: status mesin bisa berubah dari perangkat lain selama dialog terbuka
          const m = j && !sedangJalan(j) && PP.mesinCocok(j, areaDari(j)).find(x => x.id === id);
          if (!m) { lewat++; return; }
          const lama = PP.idMesinJo(j), loc = PP.locDariId(id);
          if (loc) PP.pindahMesin(j, loc.area, loc.machine);
          else { j.mesin = id; j.area = m.area; j.belum_ada_mesin = false; }
          n++;
          addLog('ATUR MESIN', j.job_order_no, `${lama} → ${id}${PP.normTinta(j.tinta) ? ` (tinta ${PP.normTinta(j.tinta)})` : ''}`);
        });
        lewat += jos.length - pilihan.length;
        state.antreanSelected = {};
        selesai(`${n} JO masuk ke mesin.${lewat ? ` ${lewat} JO dilewati.` : ''}`, true);
      };
    };
    gambar();
  };

  // ---- 4. SIAPKAN SEMUA JO, KECUALI NOMOR YANG DIKETIK ----
  // Nomor boleh lengkap atau minimal 3 angka terakhir No. JO / Flight
  PP.cocokkanNomor = function cocokkanNomor(teks, jos) {
    const kena = new Set(), asing = [];
    String(teks || '').toUpperCase().split(/[\s,;]+/).filter(Boolean).forEach(tok => {
      const hit = jos.filter(j => [j.job_order_no, j.flight_no].some(v => {
        const s = String(v || '').toUpperCase();
        return s === tok || (tok.length >= 3 && s.endsWith(tok));
      }));
      if (hit.length) hit.forEach(j => kena.add(j.job_order_no)); else asing.push(tok);
    });
    return { kena, asing };
  };

  PP.bukaSiapSemua = function bukaSiapSemua(joNos) {
    const pool = () => joNos.map(cariJo).filter(j => j && !j.terkirim && j.readiness !== 'SIAP');
    const adaTahan = pool().filter(j => j.readiness === 'TAHAN').length;
    const d = PP.bukaDialog(`
      <h2 class="pp-dialog-title">Siapkan semua JO</h2>
      <div class="pp-dialog-sub">Berlaku untuk ${pool().length} JO sesuai filter di layar. Centang yang sudah lengkap.</div>
      <div class="ss-cek">
        ${['Material', 'Plat', 'Sampel'].map(x => `<label><input type="checkbox" data-ss-cek> ${x}</label>`).join('')}
      </div>
      <label class="pp-dialog-lbl" for="ssKecuali">Kecuali No. JO</label>
      <textarea id="ssKecuali" class="pp-dialog-inp" rows="3" placeholder="Contoh: 0004, 0006"></textarea>
      <div class="am-kecil">Pisahkan dengan koma atau spasi. Boleh 3 angka terakhir atau lebih.</div>
      ${adaTahan ? `<label class="am-ket" style="margin-top:10px;display:block"><input type="checkbox" id="ssTahan"> Ikutkan juga ${adaTahan} JO yang sedang ditahan</label>` : ''}
      <div class="tn-info" id="ssHasil" aria-live="polite"></div>
      <div class="pp-dialog-btns">
        <button type="button" class="pp-dialog-btn" data-no>Batal</button>
        <button type="button" class="pp-dialog-btn is-main" data-ok disabled>Tandai Siap</button>
      </div>`);
    const inp = d.querySelector('#ssKecuali'), out = d.querySelector('#ssHasil'), ok = d.querySelector('[data-ok]'), tahan = d.querySelector('#ssTahan');
    const cek = [...d.querySelectorAll('[data-ss-cek]')];

    const hitung = () => {
      const p = pool();
      const { kena, asing } = PP.cocokkanNomor(inp.value, p);
      const calon = p.filter(j => !kena.has(j.job_order_no) && (j.readiness !== 'TAHAN' || (tahan && tahan.checked)));
      return { calon, kena: [...kena], asing };
    };
    const segar = () => {
      const { calon, kena, asing } = hitung();
      const lengkap = cek.every(c => c.checked);
      out.classList.toggle('is-err', !!asing.length);
      out.innerHTML = `<strong>${calon.length} JO</strong> akan ditandai siap.`
        + (kena.length ? `<br>Dikecualikan ${kena.length}: ${E(kena.join(', '))}` : '')
        + (asing.length ? `<br>Tidak ditemukan di daftar: ${E(asing.join(', '))}. Perbaiki atau hapus dulu.` : '')
        + (lengkap ? '' : '<br>Centang Material, Plat, dan Sampel dulu.');
      ok.disabled = !calon.length || !!asing.length || !lengkap;
      ok.textContent = `Tandai ${calon.length} JO Siap`;
    };
    inp.oninput = segar;
    cek.concat(tahan || []).forEach(c => { c.onchange = segar; });
    segar();
    d.querySelector('[data-no]').onclick = PP.tutupDialog;
    ok.onclick = () => {
      const { calon, asing, kena } = hitung();
      if (!calon.length || asing.length) { segar(); return; }
      PP.tutupDialog();
      markJoReady(calon.map(j => j.job_order_no));
      showToast(`${calon.length} JO ditandai siap.${kena.length ? ` ${kena.length} JO dikecualikan.` : ''}`, true);
    };
  };
})();
