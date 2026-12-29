const navGroups = [
  {
    label: 'AKSES & LISENSI',
    items: [
      ['licenses','Lisensi','key','Kunci lisensi dan masa berlaku'],
      ['services','Layanan','layers','Pengaturan layanan'],
      ['safelinku','SafeLinkU','link','Integrasi SafeLinkU'],
      ['provider','Penyedia','sliders','Konfigurasi penyedia kunci'],
    ],
  },
  {
    label: 'SCRIPT',
    items: [
      ['scripts','Script','code','Pengelolaan dan distribusi script'],
      ['script-delivery','Distribusi Script','send','Distribusi script publik'],
    ],
  },
  {
    label: 'PERANGKAT',
    items: [
      ['hwid','Perangkat','devices','Pengikatan dan kontrol perangkat'],
    ],
  },
];

const iconPaths = {
  key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9m-4 0h4v4M14 9l2 2m-5 1 2 2"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5M3 16l9 5 9-5"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.1 0l2-2a5 5 0 0 0-7.1-7.1l-1.1 1.1"/><path d="M14 11a5 5 0 0 0-7.1 0l-2 2a5 5 0 0 0 7.1 7.1l1.1-1.1"/>',
  sliders: '<path d="M4 21v-7m0-4V3m8 18v-9m0-4V3m8 18v-5m0-4V3"/><path d="M2 14h4m4-6h4m4 8h4"/>',
  code: '<path d="m8 7-5 5 5 5M16 7l5 5-5 5M14 4l-4 16"/>',
  send: '<path d="m22 2-7 20-4-9-9-4 20-7Z"/><path d="M22 2 11 13"/>',
  devices: '<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8m-4-4v4"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  up: '<path d="m6 14 6-6 6 6"/>',
};
const iconSvg = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${iconPaths[name] || iconPaths.layers}</g></svg>`;

const sections = navGroups.flatMap((group) => group.items);
const app = document.querySelector('#app');
const esc = (v) => String(v ?? '—').replace(/[&<>\"']/g, (c) => ({ '&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',"'":'&#39;' }[c]));

app.innerHTML = `<div class="shell"><div class="shell-atmosphere" aria-hidden="true"><span class="shell-glow shell-glow-a"></span><span class="shell-glow shell-glow-b"></span><span class="shell-rim"></span></div><aside class="sidebar" id="sidebar" aria-label="Navigasi Script"><div class="brand"><img class="brand-logo" src="/assets/brand/frezen-logo-horizontal.png?v=brand-01" alt="Frezen" width="278" height="84"></div><div class="nav" id="nav"></div><div class="side-bottom"><div class="side-foot"><span class="dot"></span><span>Sistem terlindungi</span></div><div class="side-user"><div id="side-avatar" class="side-avatar">O</div><div class="side-user-copy"><b id="side-user-name">Owner</b><small id="side-user-email">Akun terautentikasi</small></div><span class="side-user-chevron" aria-hidden="true"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m6 14 6-6 6 6"/></g></svg></span></div></div></aside><div class="overlay" id="overlay"></div><main class="main"><header class="top"><div class="top-left"><button class="menu" id="menu" aria-label="Buka navigasi">${iconSvg('menu')}</button><div><p class="eyebrow">FREZEN / SCRIPT</p><h1 id="title">Lisensi</h1></div></div><div class="top-right"><span id="user-name" class="eyebrow">Owner</span><div id="avatar" class="avatar">O</div></div></header><section class="content" id="content"></section></main></div>`;

const nav = document.querySelector('#nav');
const content = document.querySelector('#content');
const title = document.querySelector('#title');
const sidebar = document.querySelector('#sidebar');
const overlay = document.querySelector('#overlay');
nav.innerHTML = navGroups.map((group) => `<section class="nav-group" aria-label="${esc(group.label)}"><div class="nav-group-label">${esc(group.label)}</div>${group.items.map(([id, label, glyph, description]) => `<button class="nav-item ${id === 'licenses' ? 'active' : ''}" data-section="${id}" title="${esc(description)}" aria-label="${esc(label)}"><i aria-hidden="true">${iconSvg(glyph)}</i><span>${esc(label)}</span></button>`).join('')}</section>`).join('');

function loading(message = 'Memuat…') { content.innerHTML = `<section class="panel loading"><div class="spinner"></div><b>${esc(message)}</b><span>Mengambil data workspace…</span></section>`; }

function renderSection(id) {
  const panelName = { licenses: 'licenses', hwid: 'hwid', scripts: 'scripts', 'script-delivery': 'script-delivery', safelinku: 'safelinku', services: 'services', provider: 'provider' }[id];
  if (panelName && window.FrezenDashboardPanels?.[panelName]) return window.FrezenDashboardPanels[panelName]();
  loading(`${sections.find((s) => s[0] === id)?.[1] || 'Panel'} sedang dimuat…`);
}

async function loadCurrentUser() {
  try {
    const response = await fetch('/api/v1/dashboard/overview?range=24h', { credentials: 'same-origin', headers: { accept: 'application/json' } });
    if (response.status === 401 || response.status === 403) { location.href = '/login'; return; }
    if (!response.ok) return;
    const data = await response.json();
    const user = data.user || data.current_user;
    if (user) {
      const display = user.username || user.email || 'Owner';
      const email = user.email || 'Akun terautentikasi';
      document.querySelector('#user-name').textContent = display;
      document.querySelector('#avatar').textContent = display.slice(0, 1).toUpperCase();
      document.querySelector('#side-user-name').textContent = display;
      document.querySelector('#side-user-email').textContent = email;
      document.querySelector('#side-avatar').textContent = display.slice(0, 1).toUpperCase();
    }
  } catch (_) {}
}

function select(id) {
  document.querySelectorAll('.nav-item').forEach((button) => button.classList.toggle('active', button.dataset.section === id));
  title.textContent = sections.find((s) => s[0] === id)?.[1] || id;
  renderSection(id);
  sidebar.classList.remove('open');
  overlay.classList.remove('show');
}

document.querySelectorAll('.nav-item').forEach((button) => button.addEventListener('click', () => select(button.dataset.section)));
document.querySelector('#menu').onclick = () => { sidebar.classList.add('open'); overlay.classList.add('show'); };
overlay.onclick = () => { sidebar.classList.remove('open'); overlay.classList.remove('show'); };
loadCurrentUser();
setTimeout(() => select('licenses'), 0);
