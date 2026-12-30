'use strict';

// ============================================================
// SKRIP UJI OTOMATIS — PT BAL (GELOMBANG 4)
// Jalankan di PowerShell (folder ptbal-produksi):
//   node test-gelombang4.js
// ============================================================

const fs = require('fs');
const path = require('path');
const vm = require('vm');

let passCount = 0;
let failCount = 0;

function check(label, ok, detail = '') {
  if (ok) {
    passCount++;
    console.log(`[LOLOS] ${label}`);
  } else {
    failCount++;
    console.log(`[GAGAL] ${label}${detail ? ' -> ' + detail : ''}`);
  }
}

function readIfExists(relPath) {
  const full = path.join(__dirname, relPath);
  return fs.existsSync(full) ? fs.readFileSync(full, 'utf8') : null;
}

console.log('=== 1. CEK FILE & SAMBUNGAN INDEX.HTML ===');
const indexHtml = readIfExists('index.html');
check('index.html ditemukan', !!indexHtml);

if (indexHtml) {
  const mustInclude = [
    'css/09-gelombang2-drawer-arsip.css',
    'js/cloud/03-ambil-data.js',
    'js/cloud/06-sesi-mulai.js',
    'js/cloud/07-aksi-keluar.js',
    'js/app/04-simpan-toast-modal.js',
    'js/app/10-laporan.js',
    'js/app/17-lacak-ekspor.js',
    'js/app/19-redesign-v6.js',
    'js/app/19a-hak-akses-divisi.js',
    'js/app/19b-arsip-berhalaman.js',
    'js/app/20-mulai-aplikasi.js'
  ];

  for (const rel of mustInclude) {
    const inHtml = indexHtml.includes(rel);
    const onDisk = fs.existsSync(path.join(__dirname, rel));
    check(`${rel} terdaftar & ada di folder`, inHtml && onDisk, `html=${inHtml}, file=${onDisk}`);
  }
}

console.log('\n=== 2. CEK DUPLIKASI & KATA KUNCI PERUBAHAN ===');
const f04 = readIfExists('js/app/04-simpan-toast-modal.js') || '';
const audioMatches = (f04.match(/let\s+_scanAudioCtx\b/g) || []).length;
check('let _scanAudioCtx muncul tepat 1 kali di 04-simpan-toast-modal.js', audioMatches === 1, `ditemukan=${audioMatches}`);
check('openModal mendukung opts.drawer', f04.includes('is-drawer'));

const f06 = readIfExists('js/cloud/06-sesi-mulai.js') || '';
check('06-sesi-mulai.js punya proteksi isNetworkError', f06.includes('isNetworkError') && f06.includes('pendingSessionRetry'));

const f07 = readIfExists('js/cloud/07-aksi-keluar.js') || '';
check('07-aksi-keluar.js mengekspos fetchArchivePage & fetchAllJobsForExport',
  f07.includes('fetchArchivePage') && f07.includes('fetchAllJobsForExport'));

const css09 = readIfExists('css/09-gelombang2-drawer-arsip.css') || '';
check('css/09-gelombang2-drawer-arsip.css berisi .is-drawer & .pp-area-bar',
  css09.includes('.is-drawer') && css09.includes('.pp-area-bar'),
  'Tambahkan blok CSS .pp-area-bar jika belum ada');

console.log('\n=== 3. UJI PARSER KERTAS JO (parsePtbalText) ===');
const f05 = readIfExists('js/app/05-scan-baca-jo.js');
if (!f05) {
  check('js/app/05-scan-baca-jo.js ditemukan', false);
} else {
  const sandbox = {
    console,
    window: {},
    document: { getElementById: () => null, querySelector: () => null, addEventListener: () => {} },
    navigator: {},
    localStorage: { getItem: () => null, setItem: () => {} },
    state: { jos: [], role: 'ppic' },
    parseNumCell: (v) => Number(String(v || '0').replace(/[.,]/g, '')) || 0,
    parseDateCell: (v) => String(v || ''),
    loadScriptOnce: async () => {},
    setTimeout,
    clearTimeout
  };

  try {
    vm.runInNewContext(f05, sandbox, { filename: '05-scan-baca-jo.js' });
    const parse = sandbox.parsePtbalText;
    check('Fungsi parsePtbalText berhasil dimuat', typeof parse === 'function');

    // Kasus 1: Kertas JO standar bersih
    const sample1 = [
      'JOB ORDER PT. MAJU JAYA ABADI / PO-88910',
      'HNM12/0640',
      'TGL SELESAI : 30/12/2026',
      'JO261222000000119',
      'FG00123456',
      'HNM123_CARE_LABEL_PN1',
      'FLEXO >> HOT CUT >> QC',
      '10 x 25 mm',
      '1.000 1.050 1.050 PCS'
    ].join('\n');
    const r1 = parse(sample1);
    check('Kasus 1 (normal) membaca No. JO', !!r1 && r1.jo === 'JO261222000000119', JSON.stringify(r1));
    check('Kasus 1 (normal) membaca Flight & Qty', !!r1 && r1.flight === 'HNM12/0640' && r1.qty === 1050, JSON.stringify(r1));
    check('Kasus 1 (normal) membaca Tgl Kirim ISO', !!r1 && r1.deliv === '2026-12-30', JSON.stringify(r1));

    // Kasus 2: Salah baca OCR pada awalan JO (J0 / 3O) dan kalimat pengganggu SETIAP OPERATOR
    const sample2 = [
      'JOB ORDER',
      'ZRA01/0401 CV. BINTANG LABEL / PO-77',
      'KET: SETIAP OPERATOR WAJIB CEK',
      '3O261227000000401',
      'FG00998877',
      'ZRA01_SIZE_LABEL',
      'WOVEN >> CENTRE FOLD',
      '2.500 PCS',
      'SELESAI 05/01/2027'
    ].join('\n');
    const r2 = parse(sample2);
    check('Kasus 2 (OCR typo 3O -> JO)', !!r2 && r2.jo === 'JO261227000000401', JSON.stringify(r2));
    check('Kasus 2 PO tidak menangkap "SETIAP OPERATOR"', !!r2 && r2.po === 'PO-77', JSON.stringify(r2));

    // Kasus 3: Teks bukan JOB ORDER harus mengembalikan null
    const r3 = parse('NOTA PEMBELIAN TOKO KERTAS 12/12/2026 Rp 50.000');
    check('Kasus 3 (teks non-JO) mengembalikan null', r3 === null, JSON.stringify(r3));
  } catch (err) {
    check('Eksekusi sandbox 05-scan-baca-jo.js', false, err.message);
  }
}

console.log('\n==========================================');
console.log(`HASIL AKHIR: ${passCount} LOLOS, ${failCount} GAGAL`);
console.log('==========================================');
process.exitCode = failCount > 0 ? 1 : 0;