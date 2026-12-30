'use strict';

// ============================================================
// 10. LAYAR AKUN & AKSES
// ============================================================
function renderAkun(el) {
  const isOnline = !!(window.PTBAL_CLOUD && window.PTBAL_CLOUD.isOnline());
  const isDark = document.documentElement.dataset.theme === 'dark';
  const roleObj = ROLES.find(r => r.id === state.role) || ROLES[0];
  const prof = state.userProfile || {};
  el.innerHTML = `
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:16px;margin-bottom:16px">
      <div class="card">
        <h3 class="card-title">Status Koneksi &amp; Sistem (v7 Production)</h3>
        <div style="display:flex;align-items:center;gap:10px;margin-bottom:12px">
          <span class="badge ${isOnline ? 'b-ok' : 'b-warn'}" style="font-size:13px;padding:6px 12px">${isOnline ? '✓ Online · Supabase Realtime Aktif' : 'Mode Lokal (Offline Browser)'}</span>
        </div>
        <p style="margin:0 0 14px;font-size:13px;color:var(--text-muted)">
          ${isOnline
            ? 'Seluruh perubahan JO, absensi mesin, dan log scan disinkronkan secara otomatis &amp; aman dengan Row Level Security (RLS) Supabase.'
            : 'Hubungkan SUPABASE_URL dan SUPABASE_ANON_KEY di Vercel Environment Variables untuk mengaktifkan login akun &amp; sinkronisasi realtime.'}
        </p>
        <div style="display:flex;flex-wrap:wrap;gap:8px">
          <button class="btn" id="akunToggleTheme">${isDark ? 'Ubah ke Mode Terang' : 'Ubah ke Mode Gelap'}</button>
          ${isOnline ? `<button class="btn" id="akunRefreshCloud">Sinkron Ulang Data</button>` : ''}
          ${isOnline ? `<button class="btn btn-err" id="akunSignOut">Keluar Akun</button>` : ''}
        </div>
      </div>

      <div class="card">
        <h3 class="card-title">Profil Akun &amp; Hak Akses Terkunci</h3>
        <div style="padding:12px;background:var(--surface-2);border-radius:10px;margin-bottom:12px;font-size:13px;line-height:1.6">
          <div><strong>Nama:</strong> ${esc(prof.full_name || roleObj.label)}</div>
          <div><strong>Email:</strong> ${esc(prof.email || '-')}</div>
          <div><strong>Peran (Terkunci):</strong> <span class="badge b-info">${esc(roleObj.label)}</span></div>
          <div><strong>Divisi / Area:</strong> ${esc(prof.divisi || roleObj.divisi)} ${prof.mesin ? `· ${esc(prof.mesin)}` : ''}</div>
        </div>
        <div style="font-size:12px;font-weight:700;color:var(--text-muted);margin-bottom:6px">Menu yang Diizinkan untuk Akun Ini:</div>
        <div style="display:flex;flex-wrap:wrap;gap:6px">
          ${(roleObj.menus || []).map(m => {
            const nav = NAV_ITEMS.find(n => n.id === m);
            return `<span class="badge b-neu">${esc(nav ? nav.label : (m === 'hp' ? 'Mode HP Lantai Pabrik' : m))}</span>`;
          }).join('')}
        </div>
      </div>
    </div>

    <div class="card">
      <h3 class="card-title">Matriks Keamanan Akses (Produksi v7)</h3>
      <div class="table-wrap" style="box-shadow:none">
        <table>
          <thead><tr><th>Peran</th><th>Divisi</th><th>Akses Utama</th><th>Kebijakan Database (RLS)</th></tr></thead>
          <tbody>
            <tr><td><strong>Master Account</strong></td><td>Semua</td><td>Semua Menu + Hapus JO</td><td><span class="badge b-ok">Full Akses + Hapus JO</span></td></tr>
            <tr><td><strong>Admin / TL PPIC</strong></td><td>PPIC</td><td>Dashboard, Papan, Input JO, Antrean, Histori, Laporan</td><td><span class="badge b-info">Tambah &amp; Ubah JO</span></td></tr>
            <tr><td><strong>Tim Produksi / Finishing / QC / Gudang</strong></td><td>Lantai Pabrik</td><td>Mode HP &amp; Histori (langsung masuk sesuai akun)</td><td><span class="badge b-work">Update Status JO Saja</span></td></tr>
            <tr><td><strong>Sales / CS</strong></td><td>Sales</td><td>Dashboard, Papan Produksi, Antrean &amp; Histori (Lacak JO)</td><td><span class="badge b-neu">Baca Saja</span></td></tr>
            <tr><td><strong>TV Display</strong></td><td>TV</td><td>Papan Produksi Layar Penuh</td><td><span class="badge b-neu">Baca Saja</span></td></tr>
          </tbody>
        </table>
      </div>
    </div>
  `;

  document.getElementById('akunToggleTheme').onclick = () => document.getElementById('btnTheme').click();
  const bRef = document.getElementById('akunRefreshCloud');
  if (bRef) bRef.onclick = () => { if (window.PTBAL_CLOUD && window.PTBAL_CLOUD.forceRefresh) window.PTBAL_CLOUD.forceRefresh(); };
  const bOut = document.getElementById('akunSignOut');
  if (bOut) bOut.onclick = () => document.getElementById('btnLogoutSidebar').click();
}
