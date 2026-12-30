let _scanAudioCtx = null;

function playScanBeep() {
  try {
    if (navigator.vibrate) navigator.vibrate(70);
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
    osc.frequency.value = 1046;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(_scanAudioCtx.destination);
    osc.start();
    osc.stop(_scanAudioCtx.currentTime + 0.11);
  } catch (e) {}
}