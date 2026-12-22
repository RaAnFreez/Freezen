const root = document.querySelector('#content');
const escapeHtml = (value) => String(value ?? '—').replace(/[&<>"']/g, (c) => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));

let devices = [];
let filter = 'all';
let query = '';

async function request(url, options = {}) {
  const response = await fetch(url, { credentials: 'same-origin', ...options, headers: { accept: 'application/json', ...(options.headers || {}) } });
  if (response.status === 401) { location.href = '/login'; throw new Error('SESSION_EXPIRED'); }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
  return data;
}

function identityStatus(device) {
  const status = String(device?.identity_status || '').toUpperCase();
  if (status === 'COMPLETE') return 'IDENTITY READY';
  if (status === 'PARTIAL') return 'IDENTITY PARTIAL';
  return 'IDENTITY NOT RECEIVED';
}

function identityClass(device) {
  const status = String(device?.identity_status || '').toUpperCase();
  if (status === 'COMPLETE') return 'active';
  if (status === 'PARTIAL') return 'pending';
  return 'blocked';
}

function primaryName(device) {
  const username = String(device?.game_username || '').trim();
  const userId = String(device?.game_user_id || '').trim();
  const fingerprint = String(device?.fingerprint || device?.id || '').replace(/-/g, '').slice(0, 12);
  if (username) return username;
  if (userId) return `Roblox User ${userId}`;
  return `HWID-${fingerprint || 'UNKNOWN'}`;
}

function shell() {
  root.innerHTML = `
    <section class="hwid-page">
      <div class="hwid-head"><div class="hwid-heading"><div class="hwid-shield">HW</div><div><p class="eyebrow">KEAMANAN PERANGKAT</p><h2>Daftar blokir HWID</h2><p>HWID dicatat otomatis saat kunci yang valid digunakan.</p></div></div><button class="hwid-ban" id="hwid-ban">Blokir</button></div>
      <div class="hwid-stats" id="hwid-stats"></div>
      <section class="hwid-card">
        <div class="hwid-toolbar"><div class="hwid-tabs"><button class="hwid-tab active" data-filter="all">Semua</button><button class="hwid-tab" data-filter="active">Aktif</button><button class="hwid-tab" data-filter="blocked">Diblokir</button></div><div class="hwid-search"><span>Cari</span><input id="hwid-search" placeholder="Cari nama pengguna, ID, HWID, atau kunci…" autocomplete="off"><button id="hwid-refresh" title="Muat ulang">Muat ulang</button></div></div>
        <div id="hwid-list"></div>
        <div id="hwid-empty" class="hwid-empty" hidden><div class="hwid-empty-icon">HW</div><b>No HWIDs recorded yet</b><span>Use a valid key through the loader to record a device.</span></div>
      </section>
    </section>`;
  root.querySelectorAll('.hwid-tab').forEach((button) => button.onclick = () => { filter = button.dataset.filter; root.querySelectorAll('.hwid-tab').forEach((tab) => tab.classList.toggle('active', tab === button)); render(); });
  root.querySelector('#hwid-search').oninput = (event) => { query = event.target.value.trim().toLowerCase(); render(); };
  root.querySelector('#hwid-refresh').onclick = load;
  root.querySelector('#hwid-ban').onclick = () => window.alert('Select Block on a recorded HWID.');
}

function renderStats(data) {
  const active = devices.filter((d) => String(d.status).toLowerCase() === 'active').length;
  const blocked = devices.filter((d) => String(d.status).toLowerCase() === 'blocked').length;
  const complete = Number(data?.stats?.identity?.complete ?? devices.filter((d) => String(d.identity_status).toUpperCase() === 'COMPLETE').length);
  const partial = Number(data?.stats?.identity?.partial ?? devices.filter((d) => String(d.identity_status).toUpperCase() === 'PARTIAL').length);
  const missing = Number(data?.stats?.identity?.not_received ?? devices.filter((d) => !String(d.identity_status || '').trim() || String(d.identity_status).toUpperCase() === 'NOT_RECEIVED').length);
  root.querySelector('#hwid-stats').innerHTML = `<div><span>Tercatat</span><strong>${devices.length}</strong><small>perangkat terdeteksi</small></div><div><span>Aktif</span><strong>${active}</strong><small>perangkat diizinkan</small></div><div><span>Diblokir</span><strong>${blocked}</strong><small>perangkat diblokir</small></div><div><span>Identitas lengkap</span><strong>${complete}</strong><small>${partial} sebagian · ${missing} missing</small></div>`;
}

function render(data) {
  renderStats(data);
  const list = root.querySelector('#hwid-list');
  const empty = root.querySelector('#hwid-empty');
  const items = devices.filter((device) => {
    const status = String(device.status || '').toLowerCase();
    if (filter !== 'all' && status !== filter) return false;
    if (!query) return true;
    return `${device.game_username || ''} ${device.game_user_id || ''} ${device.fingerprint || ''} ${device.id || ''} ${device.license_id || ''} ${device.key_name || ''} ${device.service_name || ''}`.toLowerCase().includes(query);
  });
  empty.hidden = devices.length !== 0;
  if (!items.length && devices.length) { list.innerHTML = '<div class="hwid-no-match">Tidak ada HWID yang cocok dengan filter ini.</div>'; return; }
  list.innerHTML = items.map((device) => {
    const status = String(device.status || 'unknown').toLowerCase();
    const action = status === 'blocked' ? 'Unblock' : 'Block';
    const username = String(device.game_username || '').trim();
    const userId = String(device.game_user_id || '').trim();
    const fingerprint = String(device.fingerprint || device.id || '').replace(/-/g, '').slice(0, 12);
    const identity = identityStatus(device);
    const primary = primaryName(device);
    return `<article class="hwid-row">
      <div class="hwid-main"><div class="hwid-device-icon">HW</div><div>
        <b>${escapeHtml(primary)}</b>
        <small>${escapeHtml(username ? `User ID: ${userId || 'Not reported'}` : userId ? `User ID: ${userId}` : 'Username not received')}</small>
        <small>HWID-${escapeHtml(fingerprint || 'UNKNOWN')} · ${escapeHtml(device.key_name || device.license_id || 'Kunci')}</small>
        <small>${escapeHtml(device.service_name || 'Layanan')} · Terakhir terlihat: ${escapeHtml(device.last_seen || '—')}</small>
      </div></div>
      <div><span class="hwid-status ${identityClass(device)}">${escapeHtml(identity)}</span></div>
      <div><span class="hwid-status ${escapeHtml(status)}">${escapeHtml(status)}</span></div>
      <div class="hwid-actions"><button class="hwid-action ${status === 'blocked' ? 'unblock' : 'block'}" data-action="${action.toLowerCase()}" data-id="${escapeHtml(device.id)}">${action}</button><button class="hwid-action reset" data-action="reset" data-license="${escapeHtml(device.license_id)}">Atur ulang</button></div>
    </article>`;
  }).join('');
  list.querySelectorAll('.hwid-action').forEach((button) => button.onclick = () => performAction(button.dataset.action, button.dataset.id, button.dataset.license));
}

async function load() {
  shell();
  const list = root.querySelector('#hwid-list');
  list.innerHTML = '<div class="hwid-loading"><div class="spinner"></div><b>Memuat daftar HWID…</b></div>';
  try {
    const data = await request('/api/v1/hwid/all');
    devices = Array.isArray(data.devices) ? data.devices : [];
    render(data);
  } catch (error) {
    list.innerHTML = `<div class="hwid-error"><b>Data HWID tidak dapat dimuat</b><span>${escapeHtml(error.message)}</span></div>`;
  }
}

async function performAction(action, deviceId, licenseId) {
  if (action === 'reset') {
    if (!licenseId || !confirm('Reset HWID bindings for this license?')) return;
    try { await request(`/api/v1/hwid/licenses/${encodeURIComponent(licenseId)}/reset`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }); await load(); } catch (error) { alert(`Reset failed: ${error.message}`); }
    return;
  }
  if (!deviceId || !confirm(`${action === 'block' ? 'Block' : 'Unblock'} this HWID?`)) return;
  try { await request(`/api/v1/hwid/devices/${encodeURIComponent(deviceId)}/${action}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: '{}' }); await load(); } catch (error) { alert(`Action failed: ${error.message}`); }
}

window.FrezenDashboardPanels = window.FrezenDashboardPanels || {};
window.FrezenDashboardPanels.hwid = load;
