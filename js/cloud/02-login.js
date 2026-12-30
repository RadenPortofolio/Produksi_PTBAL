'use strict';

// ============================================================
// 02. LOGIN & LUPA PASSWORD PT BAL — DESAIN NEON v2 (RINGKAS)
//     - Logo PT BAL besar & dominan (Desktop 220-300px, HP 175px)
//     - Teks singkat, bersih, tanpa paragraf/poin panjang
//     - 5 Layar: Masuk -> Lupa Password -> Cek Email -> Password Baru -> Sukses
//     - Mendukung Mode Terang & Mode Gelap (data-theme="dark" / OS)
// ============================================================

let authRecoveryMode = false;
let authSuppressSignOut = false;
let authResendTimer = null;

const AUTH_EMAIL_STORE_KEY = 'ptbal_last_login_email';

const AUTH_STATE = {
  view: 'login',       // 'login' | 'forgot' | 'sent' | 'reset' | 'done'
  lastEmail: (() => {
    try { return localStorage.getItem(AUTH_EMAIL_STORE_KEY) || ''; } catch (e) { return ''; }
  })(),
  resendLeft: 0
};

const AUTH_ICO = {
  eye: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>',
  eyeOff: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>',
  lock: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>',
  mail: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>',
  key: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"/></svg>',
  check: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6L9 17l-5-5"/></svg>',
  checkSm: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6L9 17l-5-5"/></svg>',
  back: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 18 9 12 15 6"/></svg>',
  shield: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>'
};

function injectAuthStyles() {
  if (document.getElementById('ptbalAuthStyle')) return;
  const st = document.createElement('style');
  st.id = 'ptbalAuthStyle';
  st.textContent = `
    /* === TOKEN SISTEM DESAIN NEON x PT BAL === */
    #ptbalAuthOverlay {
      --n-bg: #F7F8FA;
      --n-surface: #FFFFFF;
      --n-surface-2: #FFF8F8;
      --n-line: #E5E7EB;
      --n-text: #111827;
      --n-muted: #6B7280;
      --n-accent: #C1121F;
      --n-accent-hover: #9E0D18;
      --n-accent-soft: #FCE4E7;
      --n-ok-bg: #DCFCE7;
      --n-ok-tx: #166534;
      --n-warn-bg: #FEF3C7;
      --n-warn-tx: #92400E;
      --n-err-bg: #FEE2E2;
      --n-err-tx: #991B1B;
      --n-radius-ctl: 8px;
      --n-radius-card: 16px;

      /* Ukuran logo bisa diubah cepat di sini */
      --n-logo-desktop: clamp(220px, 24vw, 300px);
      --n-logo-mobile: 175px;

      position: fixed;
      inset: 0;
      z-index: 99999;
      background: var(--n-bg);
      color: var(--n-text);
      font-family: 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif;
      font-size: 15px;
      line-height: 1.5;
      overflow-y: auto;
      -webkit-overflow-scrolling: touch;
      display: flex;
    }

    :root[data-theme="dark"] #ptbalAuthOverlay {
      --n-bg: #0B1220;
      --n-surface: #131C2E;
      --n-surface-2: #1A253B;
      --n-line: #243049;
      --n-text: #E5E7EB;
      --n-muted: #94A3B8;
      --n-accent-soft: rgba(193, 18, 31, 0.22);
      --n-ok-bg: rgba(22, 101, 52, 0.22);
      --n-ok-tx: #86EFAC;
      --n-warn-bg: rgba(146, 64, 14, 0.24);
      --n-warn-tx: #FCD34D;
      --n-err-bg: rgba(153, 27, 27, 0.24);
      --n-err-tx: #FCA5A5;
    }

    @media (prefers-color-scheme: dark) {
      :root:not([data-theme="light"]) #ptbalAuthOverlay {
        --n-bg: #0B1220;
        --n-surface: #131C2E;
        --n-surface-2: #1A253B;
        --n-line: #243049;
        --n-text: #E5E7EB;
        --n-muted: #94A3B8;
        --n-accent-soft: rgba(193, 18, 31, 0.22);
        --n-ok-bg: rgba(22, 101, 52, 0.22);
        --n-ok-tx: #86EFAC;
        --n-warn-bg: rgba(146, 64, 14, 0.24);
        --n-warn-tx: #FCD34D;
        --n-err-bg: rgba(153, 27, 27, 0.24);
        --n-err-tx: #FCA5A5;
      }
    }

    /* === LAYOUT 2 KOLOM (LAPTOP / DESKTOP) === */
    .n-auth-grid {
      display: grid;
      grid-template-columns: minmax(380px, 46%) 1fr;
      width: 100%;
      min-height: 100dvh;
    }

    /* Panel Kiri: Fokus Logo Besar + Judul Singkat */
    .n-auth-brand {
      position: relative;
      background: linear-gradient(155deg, #BD101D 0%, #8E0914 55%, #5C050D 100%);
      color: #FFFFFF;
      padding: 48px 40px;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      text-align: center;
      overflow: hidden;
    }
    .n-auth-brand::before {
      content: '';
      position: absolute;
      inset: 0;
      background-image:
        radial-gradient(circle at 80% 18%, rgba(255, 255, 255, 0.14) 0%, transparent 42%),
        radial-gradient(circle at 18% 84%, rgba(255, 255, 255, 0.08) 0%, transparent 40%);
      pointer-events: none;
    }
    .n-auth-brand > * { position: relative; z-index: 1; }

    .n-brand-hero {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 24px;
      width: 100%;
      max-width: 420px;
    }

    /* Wadah Putih Besar agar Logo Merah PT BAL Tegas & Tajam */
    .n-brand-logo {
      background: #FFFFFF;
      padding: 26px 34px;
      border-radius: 24px;
      box-shadow: 0 20px 50px rgba(0, 0, 0, 0.28), 0 0 0 8px rgba(255, 255, 255, 0.10);
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .n-brand-logo img {
      width: var(--n-logo-desktop);
      max-width: 100%;
      height: auto;
      display: block;
      object-fit: contain;
    }
    .n-brand-logo-txt {
      color: #C1121F;
      font-weight: 800;
      font-size: 24px;
      letter-spacing: 0.02em;
    }

    .n-brand-copy h1 {
      margin: 0 0 6px;
      font-size: 32px;
      line-height: 1.2;
      font-weight: 800;
      letter-spacing: -0.02em;
      color: #FFFFFF;
    }
    .n-brand-copy p {
      margin: 0;
      font-size: 15px;
      font-weight: 500;
      color: rgba(255, 255, 255, 0.85);
      letter-spacing: 0.02em;
    }

    /* Panel Kanan: Area Form Bersih */
    .n-auth-stage {
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 32px 24px;
      background: var(--n-bg);
    }
    .n-auth-card {
      width: 100%;
      max-width: 410px;
      background: var(--n-surface);
      border: 1px solid var(--n-line);
      border-radius: var(--n-radius-card);
      padding: 32px 28px;
      box-shadow: 0 8px 28px rgba(17, 24, 39, 0.05);
    }

    /* Header Mobile (sembunyi di desktop) */
    .n-mob-head { display: none; }

    .n-auth-ico {
      width: 46px;
      height: 46px;
      border-radius: 12px;
      background: var(--n-accent-soft);
      color: var(--n-accent);
      display: flex;
      align-items: center;
      justify-content: center;
      margin-bottom: 14px;
    }
    .n-auth-ico.is-ok {
      background: var(--n-ok-bg);
      color: var(--n-ok-tx);
    }

    .n-auth-title {
      margin: 0 0 4px;
      font-size: 22px;
      font-weight: 800;
      letter-spacing: -0.02em;
      color: var(--n-text);
    }
    .n-auth-desc {
      margin: 0 0 22px;
      font-size: 13.5px;
      color: var(--n-muted);
      line-height: 1.5;
    }

    .n-auth-form {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    .n-field label {
      display: block;
      font-size: 13px;
      font-weight: 700;
      color: var(--n-text);
      margin-bottom: 6px;
    }
    .n-label-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 6px;
    }
    .n-label-row label { margin-bottom: 0; }

    .n-link-btn {
      background: none;
      border: none;
      padding: 4px 2px;
      font-family: inherit;
      font-size: 13px;
      font-weight: 700;
      color: var(--n-accent);
      cursor: pointer;
    }
    .n-link-btn:hover { text-decoration: underline; }
    .n-link-btn:focus-visible {
      outline: 2px solid var(--n-accent);
      outline-offset: 2px;
      border-radius: 4px;
    }

    .n-inp-wrap {
      position: relative;
      display: flex;
      align-items: center;
    }
    .n-inp {
      width: 100%;
      min-height: 44px;
      padding: 10px 12px;
      border-radius: var(--n-radius-ctl);
      border: 1px solid var(--n-line);
      background: var(--n-surface);
      color: var(--n-text);
      font-family: inherit;
      font-size: 15px;
      box-sizing: border-box;
      transition: border-color 0.15s ease, box-shadow 0.15s ease;
    }
    .n-inp.has-eye { padding-right: 46px; }
    .n-inp::placeholder { color: var(--n-muted); opacity: 0.75; }
    .n-inp:focus {
      outline: none;
      border-color: var(--n-accent);
      box-shadow: 0 0 0 3px rgba(193, 18, 31, 0.14);
    }

    .n-eye {
      position: absolute;
      right: 4px;
      width: 38px;
      height: 38px;
      border: none;
      background: transparent;
      color: var(--n-muted);
      border-radius: 6px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
    }
    .n-eye:hover {
      background: var(--n-accent-soft);
      color: var(--n-accent);
    }
    .n-eye:focus-visible { outline: 2px solid var(--n-accent); }

    .n-check-row {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 13px;
      color: var(--n-muted);
      cursor: pointer;
      user-select: none;
    }
    .n-check-row input {
      width: 16px;
      height: 16px;
      accent-color: var(--n-accent);
      cursor: pointer;
    }

    .n-alert {
      border-radius: var(--n-radius-ctl);
      padding: 11px 13px;
      font-size: 13px;
      line-height: 1.5;
      font-weight: 600;
    }
    .n-alert.is-err { background: var(--n-err-bg); color: var(--n-err-tx); }
    .n-alert.is-warn { background: var(--n-warn-bg); color: var(--n-warn-tx); }
    .n-alert.is-ok { background: var(--n-ok-bg); color: var(--n-ok-tx); }

    .n-btn {
      width: 100%;
      min-height: 46px;
      padding: 0 16px;
      border: none;
      border-radius: var(--n-radius-ctl);
      background: var(--n-accent);
      color: #FFFFFF;
      font-family: inherit;
      font-size: 15px;
      font-weight: 700;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      transition: background-color 0.15s ease, transform 0.1s ease, opacity 0.15s ease;
    }
    .n-btn:hover:not(:disabled) { background: var(--n-accent-hover); }
    .n-btn:active:not(:disabled) { transform: scale(0.99); }
    .n-btn:disabled { opacity: 0.6; cursor: not-allowed; }
    .n-btn:focus-visible { outline: 2px solid var(--n-accent); outline-offset: 2px; }

    .n-btn.is-ghost {
      background: transparent;
      color: var(--n-text);
      border: 1px solid var(--n-line);
    }
    .n-btn.is-ghost:hover:not(:disabled) { background: var(--n-surface-2); }

    .n-email-pill {
      display: inline-block;
      background: var(--n-accent-soft);
      color: var(--n-accent);
      border-radius: 999px;
      padding: 5px 14px;
      font-size: 13px;
      font-weight: 700;
      margin-bottom: 12px;
      word-break: break-all;
    }

    .n-rules {
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding: 10px 12px;
      border-radius: var(--n-radius-ctl);
      background: var(--n-bg);
      border: 1px solid var(--n-line);
      font-size: 12.5px;
      color: var(--n-muted);
    }
    .n-rule-item { display: flex; align-items: center; gap: 8px; }
    .n-rule-item.is-valid { color: var(--n-ok-tx); font-weight: 600; }

    .n-stack { display: flex; flex-direction: column; gap: 10px; }

    .n-foot {
      margin-top: 18px;
      padding-top: 14px;
      border-top: 1px solid var(--n-line);
      font-size: 12px;
      color: var(--n-muted);
      display: flex;
      align-items: center;
      gap: 7px;
      line-height: 1.45;
    }
    .n-foot svg { flex-shrink: 0; color: var(--n-accent); }

    /* === TAMPILAN HP / TABLET KECIL (<= 860px) === */
    @media (max-width: 860px) {
      .n-auth-grid {
        grid-template-columns: 1fr;
        min-height: 100dvh;
      }
      .n-auth-brand { display: none; }
      .n-auth-stage {
        padding: 0;
        flex-direction: column;
        justify-content: flex-start;
        align-items: stretch;
        background: var(--n-bg);
      }
      .n-mob-head {
        display: flex;
        flex-direction: column;
        align-items: center;
        text-align: center;
        gap: 12px;
        background: linear-gradient(150deg, #BD101D 0%, #790610 100%);
        color: #FFFFFF;
        padding: 30px 20px 46px;
      }
      .n-mob-logo {
        background: #FFFFFF;
        padding: 14px 22px;
        border-radius: 16px;
        box-shadow: 0 10px 24px rgba(0, 0, 0, 0.22);
      }
      .n-mob-logo img {
        width: var(--n-logo-mobile);
        max-width: 65vw;
        height: auto;
        display: block;
      }
      .n-mob-head strong {
        font-size: 17px;
        font-weight: 800;
        letter-spacing: -0.01em;
        color: #FFFFFF;
      }
      .n-auth-card {
        max-width: 440px;
        width: calc(100% - 28px);
        margin: -26px auto 28px;
        padding: 24px 20px;
        border-radius: 16px;
        box-shadow: 0 12px 30px rgba(17, 24, 39, 0.10);
      }
      .n-inp {
        min-height: 48px;
        font-size: 16px; /* Cegah auto-zoom di iOS/Android */
      }
      .n-btn {
        min-height: 48px;
        font-size: 15.5px;
      }
    }
  `;
  document.head.appendChild(st);
}

function wirePasswordToggles(root) {
  root.querySelectorAll('[data-toggle-pass]').forEach(btn => {
    btn.onclick = () => {
      const target = document.getElementById(btn.dataset.togglePass);
      if (!target) return;
      const show = target.type === 'password';
      target.type = show ? 'text' : 'password';
      btn.innerHTML = show ? AUTH_ICO.eyeOff : AUTH_ICO.eye;
      btn.setAttribute('aria-label', show ? 'Sembunyikan password' : 'Lihat password');
    };
  });
}

function stopResendCountdown() {
  if (authResendTimer) {
    clearInterval(authResendTimer);
    authResendTimer = null;
  }
}

function startResendCountdown(btnEl) {
  stopResendCountdown();
  AUTH_STATE.resendLeft = 60;
  const tick = () => {
    if (!btnEl || !document.body.contains(btnEl)) {
      stopResendCountdown();
      return;
    }
    if (AUTH_STATE.resendLeft > 0) {
      btnEl.disabled = true;
      btnEl.textContent = `Kirim Ulang (${AUTH_STATE.resendLeft} dtk)`;
      AUTH_STATE.resendLeft--;
    } else {
      btnEl.disabled = false;
      btnEl.textContent = 'Kirim Ulang Link';
      stopResendCountdown();
    }
  };
  tick();
  authResendTimer = setInterval(tick, 1000);
}

function ensureAuthOverlay(errMsg = '', viewOverride = '') {
  injectAuthStyles();
  stopResendCountdown();

  if (viewOverride) {
    AUTH_STATE.view = viewOverride;
  } else if (authRecoveryMode) {
    AUTH_STATE.view = 'reset';
  } else {
    AUTH_STATE.view = 'login';
  }

  let ov = document.getElementById('ptbalAuthOverlay');
  if (!ov) {
    ov = document.createElement('div');
    ov.id = 'ptbalAuthOverlay';
    document.body.appendChild(ov);
  }

  const logoSrc = (typeof LOGO_URI !== 'undefined' && LOGO_URI) ? LOGO_URI : '';
  const logoHtml = logoSrc
    ? `<img src="${logoSrc}" alt="PT Berlian Artha Label">`
    : `<span class="n-brand-logo-txt">PT BAL</span>`;

  let cardHtml = '';

  if (AUTH_STATE.view === 'forgot') {
    cardHtml = `
      <div class="n-auth-ico">${AUTH_ICO.lock}</div>
      <h2 class="n-auth-title">Lupa Password</h2>
      <p class="n-auth-desc">Masukkan email akun Anda untuk menerima link reset.</p>
      <form id="ptbalForgotForm" class="n-auth-form">
        <div class="n-field">
          <label for="ptbalForgotEmail">Email</label>
          <input id="ptbalForgotEmail" class="n-inp" type="email" required autocomplete="email"
                 placeholder="nama@email.com" value="${escHtml(AUTH_STATE.lastEmail)}">
        </div>
        <div id="ptbalForgotMsg" class="n-alert is-err" style="display:${errMsg ? 'block' : 'none'}">${escHtml(errMsg)}</div>
        <button id="ptbalForgotBtn" type="submit" class="n-btn">Kirim Link Reset</button>
        <button id="ptbalBackLogin" type="button" class="n-btn is-ghost">${AUTH_ICO.back} <span>Kembali</span></button>
      </form>
      <div class="n-foot">
        ${AUTH_ICO.shield}
        <span>Akun <strong>@ptbal.local</strong> reset melalui Admin IT.</span>
      </div>
    `;
  } else if (AUTH_STATE.view === 'sent') {
    cardHtml = `
      <div class="n-auth-ico">${AUTH_ICO.mail}</div>
      <h2 class="n-auth-title">Cek Email Anda</h2>
      <div class="n-email-pill">${escHtml(AUTH_STATE.lastEmail || '-')}</div>
      <p class="n-auth-desc">Link reset sudah dikirim. Cek kotak masuk atau folder <strong>Spam</strong>.</p>
      <div id="ptbalSentMsg" class="n-alert is-ok" style="display:none;margin-bottom:14px"></div>
      <div class="n-stack">
        <button id="ptbalResendBtn" type="button" class="n-btn">Kirim Ulang Link</button>
        <button id="ptbalBackLogin" type="button" class="n-btn is-ghost">${AUTH_ICO.back} <span>Kembali</span></button>
      </div>
    `;
  } else if (AUTH_STATE.view === 'reset') {
    cardHtml = `
      <div class="n-auth-ico">${AUTH_ICO.key}</div>
      <h2 class="n-auth-title">Password Baru</h2>
      <p class="n-auth-desc">Buat password baru untuk akun Anda.</p>
      <form id="ptbalResetForm" class="n-auth-form">
        <div class="n-field">
          <label for="ptbalNewPass1">Password Baru</label>
          <div class="n-inp-wrap">
            <input id="ptbalNewPass1" class="n-inp has-eye" type="password" required minlength="6"
                   autocomplete="new-password" placeholder="Minimal 6 karakter">
            <button type="button" class="n-eye" data-toggle-pass="ptbalNewPass1" aria-label="Lihat password">${AUTH_ICO.eye}</button>
          </div>
        </div>
        <div class="n-field">
          <label for="ptbalNewPass2">Ulangi Password</label>
          <div class="n-inp-wrap">
            <input id="ptbalNewPass2" class="n-inp has-eye" type="password" required minlength="6"
                   autocomplete="new-password" placeholder="Ketik ulang password">
            <button type="button" class="n-eye" data-toggle-pass="ptbalNewPass2" aria-label="Lihat password">${AUTH_ICO.eye}</button>
          </div>
        </div>
        <div class="n-rules" aria-live="polite">
          <div class="n-rule-item" id="nRuleLen">${AUTH_ICO.checkSm} <span>Minimal 6 karakter</span></div>
          <div class="n-rule-item" id="nRuleMatch">${AUTH_ICO.checkSm} <span>Password cocok</span></div>
        </div>
        <div id="ptbalResetErr" class="n-alert is-err" style="display:${errMsg ? 'block' : 'none'}">${escHtml(errMsg)}</div>
        <button id="ptbalResetBtn" type="submit" class="n-btn">Simpan Password</button>
      </form>
    `;
  } else if (AUTH_STATE.view === 'done') {
    cardHtml = `
      <div class="n-auth-ico is-ok">${AUTH_ICO.check}</div>
      <h2 class="n-auth-title">Password Diperbarui</h2>
      <p class="n-auth-desc">Silakan masuk kembali dengan password baru Anda.</p>
      <button id="ptbalGoLoginNow" type="button" class="n-btn">Masuk Sekarang</button>
    `;
  } else {
    cardHtml = `
      <h2 class="n-auth-title">Masuk</h2>
      <p class="n-auth-desc">Gunakan akun divisi PT BAL Anda.</p>
      <form id="ptbalLoginForm" class="n-auth-form">
        <div class="n-field">
          <label for="ptbalLoginEmail">Email</label>
          <input id="ptbalLoginEmail" class="n-inp" type="email" required autocomplete="username"
                 placeholder="nama@ptbal.local" value="${escHtml(AUTH_STATE.lastEmail)}">
        </div>
        <div class="n-field">
          <div class="n-label-row">
            <label for="ptbalLoginPass">Password</label>
            <button type="button" class="n-link-btn" id="ptbalGoForgot">Lupa password?</button>
          </div>
          <div class="n-inp-wrap">
            <input id="ptbalLoginPass" class="n-inp has-eye" type="password" required autocomplete="current-password"
                   placeholder="Masukkan password">
            <button type="button" class="n-eye" data-toggle-pass="ptbalLoginPass" aria-label="Lihat password">${AUTH_ICO.eye}</button>
          </div>
        </div>
        <label class="n-check-row">
          <input type="checkbox" id="ptbalRememberEmail" ${AUTH_STATE.lastEmail ? 'checked' : ''}>
          <span>Ingat email saya</span>
        </label>
        <div id="ptbalLoginErr" class="n-alert is-err" style="display:${errMsg ? 'block' : 'none'}">${escHtml(errMsg)}</div>
        <button id="ptbalLoginBtn" type="submit" class="n-btn">Masuk</button>
      </form>
      <div class="n-foot">
        ${AUTH_ICO.shield}
        <span>Akses menu otomatis mengikuti divisi akun Anda.</span>
      </div>
    `;
  }

  ov.innerHTML = `
    <div class="n-auth-grid">
      <aside class="n-auth-brand" aria-label="PT Berlian Artha Label">
        <div class="n-brand-hero">
          <div class="n-brand-logo">${logoHtml}</div>
          <div class="n-brand-copy">
            <h1>Tracking Progress</h1>
            <p>PT Berlian Artha Label</p>
          </div>
        </div>
      </aside>

      <main class="n-auth-stage">
        <header class="n-mob-head">
          <div class="n-mob-logo">${logoHtml}</div>
          <strong>Tracking Progress</strong>
        </header>
        <section class="n-auth-card" aria-label="Formulir Autentikasi">
          ${cardHtml}
        </section>
      </main>
    </div>
  `;

  wirePasswordToggles(ov);

  // ---- LAYAR 1: MASUK ----
  const loginForm = document.getElementById('ptbalLoginForm');
  if (loginForm) {
    const goForgot = document.getElementById('ptbalGoForgot');
    if (goForgot) {
      goForgot.onclick = () => {
        const mailInp = document.getElementById('ptbalLoginEmail');
        if (mailInp && mailInp.value.trim()) AUTH_STATE.lastEmail = mailInp.value.trim();
        ensureAuthOverlay('', 'forgot');
      };
    }

    loginForm.onsubmit = async (e) => {
      e.preventDefault();
      const email = document.getElementById('ptbalLoginEmail').value.trim();
      const password = document.getElementById('ptbalLoginPass').value;
      const remember = document.getElementById('ptbalRememberEmail');
      const btn = document.getElementById('ptbalLoginBtn');
      const errEl = document.getElementById('ptbalLoginErr');

      AUTH_STATE.lastEmail = email;
      try {
        if (remember && remember.checked) localStorage.setItem(AUTH_EMAIL_STORE_KEY, email);
        else localStorage.removeItem(AUTH_EMAIL_STORE_KEY);
      } catch (eStore) {}

      btn.disabled = true;
      btn.textContent = 'Memeriksa...';
      errEl.style.display = 'none';

      try {
        const { data, error } = await sb.auth.signInWithPassword({ email, password });
        if (error) throw error;
        await bootstrapSession(data.session);
      } catch (err) {
        const msg = String(err && err.message || '');
        const friendly = /invalid login credentials/i.test(msg)
          ? 'Email atau password salah.'
          : (/too many requests/i.test(msg)
            ? 'Terlalu banyak percobaan. Tunggu 1 menit lalu coba lagi.'
            : ('Gagal masuk: ' + (msg || 'Periksa koneksi dan akun Anda.')));
        errEl.textContent = friendly;
        errEl.style.display = 'block';
        btn.disabled = false;
        btn.textContent = 'Masuk';
      }
    };
  }

  // ---- LAYAR 2: LUPA PASSWORD ----
  const forgotForm = document.getElementById('ptbalForgotForm');
  if (forgotForm) {
    const btnBack = document.getElementById('ptbalBackLogin');
    if (btnBack) btnBack.onclick = () => ensureAuthOverlay('', 'login');

    forgotForm.onsubmit = async (e) => {
      e.preventDefault();
      const email = document.getElementById('ptbalForgotEmail').value.trim();
      const btn = document.getElementById('ptbalForgotBtn');
      const msgEl = document.getElementById('ptbalForgotMsg');
      AUTH_STATE.lastEmail = email;

      if (email.toLowerCase().endsWith('.local')) {
        msgEl.className = 'n-alert is-warn';
        msgEl.textContent = 'Akun @ptbal.local tidak punya email masuk. Hubungi Admin IT untuk reset.';
        msgEl.style.display = 'block';
        return;
      }

      btn.disabled = true;
      btn.textContent = 'Mengirim...';
      msgEl.style.display = 'none';

      try {
        const redirectTo = window.location.origin + window.location.pathname;
        const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo });
        if (error) throw error;
        ensureAuthOverlay('', 'sent');
      } catch (err) {
        msgEl.className = 'n-alert is-err';
        msgEl.textContent = 'Gagal mengirim link: ' + (err.message || 'Coba lagi sebentar.');
        msgEl.style.display = 'block';
        btn.disabled = false;
        btn.textContent = 'Kirim Link Reset';
      }
    };
  }

  // ---- LAYAR 3: CEK EMAIL ----
  const resendBtn = document.getElementById('ptbalResendBtn');
  if (resendBtn) {
    const btnBack = document.getElementById('ptbalBackLogin');
    if (btnBack) btnBack.onclick = () => ensureAuthOverlay('', 'login');

    startResendCountdown(resendBtn);
    resendBtn.onclick = async () => {
      if (!AUTH_STATE.lastEmail) return ensureAuthOverlay('', 'forgot');
      const msgEl = document.getElementById('ptbalSentMsg');
      resendBtn.disabled = true;
      resendBtn.textContent = 'Mengirim...';
      try {
        const redirectTo = window.location.origin + window.location.pathname;
        const { error } = await sb.auth.resetPasswordForEmail(AUTH_STATE.lastEmail, { redirectTo });
        if (error) throw error;
        if (msgEl) {
          msgEl.className = 'n-alert is-ok';
          msgEl.textContent = 'Link reset baru berhasil dikirim.';
          msgEl.style.display = 'block';
        }
        startResendCountdown(resendBtn);
      } catch (err) {
        if (msgEl) {
          msgEl.className = 'n-alert is-err';
          msgEl.textContent = 'Gagal kirim ulang: ' + (err.message || 'Coba lagi sebentar.');
          msgEl.style.display = 'block';
        }
        resendBtn.disabled = false;
        resendBtn.textContent = 'Kirim Ulang Link';
      }
    };
  }

  // ---- LAYAR 4: BUAT PASSWORD BARU ----
  const resetForm = document.getElementById('ptbalResetForm');
  if (resetForm) {
    const p1El = document.getElementById('ptbalNewPass1');
    const p2El = document.getElementById('ptbalNewPass2');
    const rLen = document.getElementById('nRuleLen');
    const rMatch = document.getElementById('nRuleMatch');

    const syncRules = () => {
      const v1 = p1El.value || '';
      const v2 = p2El.value || '';
      if (rLen) rLen.classList.toggle('is-valid', v1.length >= 6);
      if (rMatch) rMatch.classList.toggle('is-valid', v1.length >= 6 && v1 === v2);
    };
    p1El.oninput = syncRules;
    p2El.oninput = syncRules;

    resetForm.onsubmit = async (e) => {
      e.preventDefault();
      const p1 = p1El.value;
      const p2 = p2El.value;
      const btn = document.getElementById('ptbalResetBtn');
      const errEl = document.getElementById('ptbalResetErr');

      if (p1.length < 6) {
        errEl.textContent = 'Password minimal 6 karakter.';
        errEl.style.display = 'block';
        return;
      }
      if (p1 !== p2) {
        errEl.textContent = 'Password belum cocok.';
        errEl.style.display = 'block';
        return;
      }

      btn.disabled = true;
      btn.textContent = 'Menyimpan...';
      errEl.style.display = 'none';

      try {
        const { error } = await sb.auth.updateUser({ password: p1 });
        if (error) throw error;

        authRecoveryMode = false;
        if (window.history && window.history.replaceState) {
          window.history.replaceState(null, '', window.location.pathname);
        }

        authSuppressSignOut = true;
        try { await sb.auth.signOut(); } catch (eSign) {}
        authSuppressSignOut = false;

        ensureAuthOverlay('', 'done');
      } catch (err) {
        errEl.textContent = 'Gagal menyimpan: ' + (err.message || 'Link mungkin sudah kedaluwarsa.');
        errEl.style.display = 'block';
        btn.disabled = false;
        btn.textContent = 'Simpan Password';
      }
    };
  }

  // ---- LAYAR 5: SUKSES ----
  const btnGoLogin = document.getElementById('ptbalGoLoginNow');
  if (btnGoLogin) {
    btnGoLogin.onclick = () => ensureAuthOverlay('', 'login');
  }
}

function removeAuthOverlay() {
  stopResendCountdown();
  const ov = document.getElementById('ptbalAuthOverlay');
  if (ov) ov.remove();
}