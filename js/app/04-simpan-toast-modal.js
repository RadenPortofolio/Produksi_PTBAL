'use strict';

let state = loadState();
let undoTimer = null;
let undoSnapshot = null;
let camStream = null;


function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.jos)) {
        return {
          ...makeEmptyState(),
          ...parsed,
          hpUnlocked: true,
          importPreview: null,
          hpCamActive: false,
          inputPdfBusy: false,
          inputOcrBusy: false,
          inputOcrPct: 0
        };
      }
    }
  } catch (e) {}
  return makeEmptyState();
}

function saveState() {
  try {
    const toSave = {
      ...state,
      importPreview: null,
      hpCamActive: false,
      inputPhotoPreview: '',
      inputPdfBusy: false,
      inputPdfRaw: '',
      inputOcrBusy: false,
      inputOcrRaw: '',
      inputDraft: null
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(toSave));
  } catch (e) {}
  if (window.PTBAL_CLOUD) window.PTBAL_CLOUD.scheduleSync(state);
}

function addLog(aksi, jo, detail, divisiOverride) {
  const roleObj = ROLES.find(r => r.id === state.role) || ROLES[0];
  const prof = state.userProfile;
  const who = (prof && prof.full_name) ? prof.full_name : roleObj.label;
  const div = divisiOverride || (prof && prof.divisi) || roleObj.divisi;
  state.logs.unshift({
    ts: nowTime(),
    user: who,
    divisi: div,
    jo: jo || '-',
    aksi,
    detail
  });
  if (state.logs.length > 300) state.logs.length = 300;
  if (window.PTBAL_CLOUD) window.PTBAL_CLOUD.pushLog(state.logs[0]);
}

function showToast(msg, allowUndo = false) {
  const wrap = document.getElementById('toastWrap');
  wrap.innerHTML = '';
  const el = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = `<span>${esc(msg)}</span>` + (allowUndo ? `<button class="toast-undo" id="btnUndoToast">Batalkan (10 dtk)</button>` : '');
  wrap.appendChild(el);
  clearTimeout(undoTimer);
  if (allowUndo) {
    document.getElementById('btnUndoToast').onclick = () => {
      if (undoSnapshot) {
        // Status & tinta mesin tidak ikut mundur: bisa jadi baru diubah PPIC dari perangkat lain
        state = { ...JSON.parse(undoSnapshot), machines: state.machines };
        undoSnapshot = null;
        saveState();
        wrap.innerHTML = '';
        showToast('Aksi terakhir dibatalkan.');
        render();
      }
    };
    // 10000 ms = 10 detik durasi toast dengan tombol Batalkan
    undoTimer = setTimeout(() => { undoSnapshot = null; wrap.innerHTML = ''; }, 10000);
  } else {
    // 3800 ms = 3,8 detik durasi toast biasa
    undoTimer = setTimeout(() => { wrap.innerHTML = ''; }, 3800);
  }
}

function captureUndo() {
  undoSnapshot = JSON.stringify({ ...state, importPreview: null, hpCamActive: false, inputPhotoPreview: '' });
}

// === PERUBAHAN LANGKAH 3A: Dukungan Panel Samping (Drawer) & Tombol Esc ===
function openModal(html, opts = {}) {
  const backdrop = document.getElementById('modalBackdrop');
  const box = document.getElementById('modalBox');
  // Jika opts.drawer = true, pasang kelas CSS "is-drawer" (panel kanan di laptop)
  backdrop.classList.toggle('is-drawer', !!opts.drawer);
  box.innerHTML = html;
  backdrop.classList.add('open');
}

function closeModal() {
  // Matikan kamera jika modal scan lama (#modalJoCamWrap) atau modal v8 (#v8LiveWrap) terbuka
  const hasCamWrap = document.getElementById('modalJoCamWrap') || document.getElementById('v8LiveWrap');
  if (hasCamWrap && typeof stopCamera === 'function') stopCamera();

  const backdrop = document.getElementById('modalBackdrop');
  const box = document.getElementById('modalBox');
  if (backdrop) backdrop.classList.remove('open', 'is-drawer');
  if (box) {
    box.classList.remove('is-drawer');
    box.innerHTML = '';
  }
}

document.getElementById('modalBackdrop').addEventListener('click', (e) => {
  if (e.target.id === 'modalBackdrop') closeModal();
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    const bd = document.getElementById('modalBackdrop');
    if (bd && bd.classList.contains('open')) closeModal();
  }
});
// === AKHIR PERUBAHAN LANGKAH 3A ===

const _loadedScripts = new Map();

function loadScriptOnce(url) {
  if (_loadedScripts.has(url)) return _loadedScripts.get(url);
  const p = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = url;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => { _loadedScripts.delete(url); reject(new Error('Gagal memuat modul ' + url)); };
    document.head.appendChild(s);
  });
  _loadedScripts.set(url, p);
  return p;
}

// === KODE PLAYSCANBEEP KAMU (TETAP DIPERTAHANKAN) ===
let _scanAudioCtx = null;

function playScanBeep() {
  try {
    if (navigator.vibrate) navigator.vibrate(70); // getar 70 ms (ubah 0 jika tidak mau getar)
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!_scanAudioCtx || _scanAudioCtx.state === 'closed') {
      _scanAudioCtx = new AC();
    }
    if (_scanAudioCtx.state === 'suspended') {
      _scanAudioCtx.resume().catch(() => {});
    }
    const osc = _scanAudioCtx.createOscillator();
    const gain = _scanAudioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 1046; // tinggi nada bip (Hz)
    gain.gain.value = 0.08;     // volume bip (0.01 pelan - 0.3 keras)
    osc.connect(gain);
    gain.connect(_scanAudioCtx.destination);
    osc.start();
    osc.stop(_scanAudioCtx.currentTime + 0.11); // durasi bunyi 0,11 detik
  } catch (e) {}
}

function stopCamera() {
  if (camStream) {
    camStream.getTracks().forEach(t => t.stop());
    camStream = null;
  }
  state.hpCamActive = false;
}