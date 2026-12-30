'use strict';

// ============================================================
// 12E. TIMER NOTIFIKASI BATALKAN (UNDO) 5 DETIK (0 -> 5 DTK)
// ============================================================

(function initToastUndoTimer() {
  if (typeof window.showToast !== 'function' || window.showToast._ppWrapped) return;

  const origShowToast = window.showToast;
  let ppToastInterval = null;
  let ppToastTimeout = null;

  const wrappedToast = function (msg, withUndo = false) {
    if (ppToastInterval) { clearInterval(ppToastInterval); ppToastInterval = null; }
    if (ppToastTimeout) { clearTimeout(ppToastTimeout); ppToastTimeout = null; }

    origShowToast(msg, withUndo);

    const wrap = document.getElementById('toastWrap');
    if (!wrap || !wrap.lastElementChild) return;
    const toastEl = wrap.lastElementChild;

    const undoSec = (window.PP && window.PP.UNDO_SECONDS) || 5;
    const totalMs = undoSec * 1000;
    const hasUndoBtn = !!toastEl.querySelector('.toast-undo') || !!withUndo;
    const durMs = hasUndoBtn ? totalMs : 3500;

    toastEl.classList.add('pp-toast-5s');

    const undoBtn = toastEl.querySelector('.toast-undo');
    if (undoBtn) {
      undoBtn.textContent = 'Batalkan';
      undoBtn.addEventListener('click', () => {
        if (ppToastInterval) clearInterval(ppToastInterval);
        if (ppToastTimeout) clearTimeout(ppToastTimeout);
      });
    }

    let timerBadge = null;
    if (hasUndoBtn) {
      timerBadge = document.createElement('span');
      timerBadge.className = 'pp-toast-timer';
      timerBadge.textContent = `0/${undoSec} dtk`;
      if (undoBtn) toastEl.insertBefore(timerBadge, undoBtn);
      else toastEl.appendChild(timerBadge);
    }

    const bar = document.createElement('div');
    bar.className = 'pp-toast-bar';
    const fill = document.createElement('div');
    fill.className = 'pp-toast-fill';
    bar.appendChild(fill);
    toastEl.appendChild(bar);

    const startAt = Date.now();
    ppToastInterval = setInterval(() => {
      if (!toastEl.isConnected) { clearInterval(ppToastInterval); return; }
      const elapsed = Math.min(durMs, Date.now() - startAt);
      fill.style.width = `${((elapsed / durMs) * 100).toFixed(1)}%`;
      if (timerBadge) {
        const sec = Math.min(undoSec, Math.floor(elapsed / 1000));
        timerBadge.textContent = `${sec}/${undoSec} dtk`;
      }
    }, 80);

    ppToastTimeout = setTimeout(() => {
      if (ppToastInterval) clearInterval(ppToastInterval);
      if (toastEl.isConnected) toastEl.remove();
    }, durMs);
  };

  wrappedToast._ppWrapped = true;
  window.showToast = wrappedToast;
})();