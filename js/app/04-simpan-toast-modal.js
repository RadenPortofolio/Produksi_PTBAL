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
        state = JSON.parse(undoSnapshot);
        undoSnapshot = null;
        saveState();
        wrap.innerHTML = '';
        showToast('Aksi terakhir dibatalkan.');
        render();
      }
    };
    undoTimer = setTimeout(() => { undoSnapshot = null; wrap.innerHTML = ''; }, 10000);
  } else {
    undoTimer = setTimeout(() => { wrap.innerHTML = ''; }, 3800);
  }
}

function captureUndo() {
  undoSnapshot = JSON.stringify({ ...state, importPreview: null, hpCamActive: false, inputPhotoPreview: '' });
}

function openModal(html) {
  document.getElementById('modalBox').innerHTML = html;
  document.getElementById('modalBackdrop').classList.add('open');
}
function closeModal() {
  if (document.getElementById('modalJoCamWrap')) stopCamera();
  document.getElementById('modalBackdrop').classList.remove('open');
  document.getElementById('modalBox').innerHTML = '';
}
document.getElementById('modalBackdrop').addEventListener('click', (e) => {
  if (e.target.id === 'modalBackdrop') closeModal();
});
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

function playScanBeep() {
  try {
    if (navigator.vibrate) navigator.vibrate(70);
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 1046;
    gain.gain.value = 0.08;
    osc.connect(gain); gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.11);
  } catch (e) {}
}

function stopCamera() {
  if (camStream) {
    camStream.getTracks().forEach(t => t.stop());
    camStream = null;
  }
  state.hpCamActive = false;
}
