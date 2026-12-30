'use strict';

  function ensureAuthOverlay(errMsg = '') {
    let ov = document.getElementById('ptbalAuthOverlay');
    if (!ov) {
      ov = document.createElement('div');
      ov.id = 'ptbalAuthOverlay';
      ov.style.cssText = 'position:fixed;inset:0;z-index:99999;background:linear-gradient(150deg,#1F1418 0%,#4B0D14 55%,#860915 100%);display:flex;align-items:center;justify-content:center;padding:20px;font-family:var(--font,system-ui,sans-serif)';
      document.body.appendChild(ov);
    }
    ov.innerHTML = `
      <div style="width:100%;max-width:400px;background:#fff;color:#18181B;border-radius:18px;padding:26px 24px;box-shadow:0 24px 60px rgba(0,0,0,.4)">
        <div style="text-align:center;margin-bottom:18px">
          <div style="font-size:12px;font-weight:800;letter-spacing:.08em;color:#C1121F;text-transform:uppercase">PT Berlian Artha Label</div>
          <h2 style="margin:6px 0 4px;font-size:22px;font-weight:800;color:#18181B">Login Sistem Produksi</h2>
          <div style="font-size:13px;color:#52525B">Masuk dengan akun divisi resmi Anda</div>
        </div>
        <form id="ptbalLoginForm" style="display:flex;flex-direction:column;gap:12px">
          <div>
            <label style="display:block;font-size:12px;font-weight:700;color:#3F3F46;margin-bottom:4px">Email Akun</label>
            <input id="ptbalLoginEmail" type="email" required autocomplete="username" placeholder="nama@ptbal.local" style="width:100%;min-height:44px;padding:10px 12px;border-radius:10px;border:1px solid #D4D4D8;font-size:14px;box-sizing:border-box">
          </div>
          <div>
            <label style="display:block;font-size:12px;font-weight:700;color:#3F3F46;margin-bottom:4px">Password</label>
            <input id="ptbalLoginPass" type="password" required autocomplete="current-password" placeholder="Masukkan password" style="width:100%;min-height:44px;padding:10px 12px;border-radius:10px;border:1px solid #D4D4D8;font-size:14px;box-sizing:border-box">
          </div>
          <div id="ptbalLoginErr" style="display:${errMsg ? 'block' : 'none'};background:#FEE2E2;color:#991B1B;border-radius:10px;padding:10px 12px;font-size:12.5px;font-weight:700">${escHtml(errMsg)}</div>
          <button id="ptbalLoginBtn" type="submit" style="min-height:46px;border:none;border-radius:12px;background:#C1121F;color:#fff;font-size:15px;font-weight:800;cursor:pointer;margin-top:4px">Masuk</button>
        </form>
        <div style="margin-top:14px;text-align:center;font-size:11.5px;color:#71717A">Hak akses terkunci otomatis sesuai peran akun di database.</div>
      </div>
    `;
    const form = document.getElementById('ptbalLoginForm');
    form.onsubmit = async (e) => {
      e.preventDefault();
      const email = document.getElementById('ptbalLoginEmail').value.trim();
      const password = document.getElementById('ptbalLoginPass').value;
      const btn = document.getElementById('ptbalLoginBtn');
      const errEl = document.getElementById('ptbalLoginErr');
      btn.disabled = true;
      btn.textContent = 'Memeriksa akun...';
      errEl.style.display = 'none';
      try {
        const { data, error } = await sb.auth.signInWithPassword({ email, password });
        if (error) throw error;
        await bootstrapSession(data.session);
      } catch (err) {
        errEl.textContent = 'Login gagal: ' + (err.message || 'Periksa email dan password Anda.');
        errEl.style.display = 'block';
        btn.disabled = false;
        btn.textContent = 'Masuk';
      }
    };
  }

  function removeAuthOverlay() {
    const ov = document.getElementById('ptbalAuthOverlay');
    if (ov) ov.remove();
  }
