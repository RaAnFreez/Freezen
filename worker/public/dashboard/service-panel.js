const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
const KEY = 'frezen.services.v1';
const read = () => { try { const value = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(value) ? value : []; } catch { return []; } };
const write = (value) => { try { localStorage.setItem(KEY, JSON.stringify(value)); } catch {} };
const id = () => crypto.randomUUID();
const slugify = (value) => value.toLowerCase().trim().replace(/[^a-z0-9-_]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50);
const keyUrl = (slug) => `${location.origin}/get-key/${encodeURIComponent(slug)}`;

function modal({ edit = false, service = null }) {
  const wrap = document.createElement('div');
  wrap.classNama = 'service-modal-backdrop';
  const days = ['Sen','Sel','Rab','Kam','Jum','Sab','Min'];
  wrap.innerHTML = `<section class="service-modal" role="dialog" aria-modal="true"><div class="service-modal-head"><div><div class="service-icon" aria-hidden="true"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></g></svg></div><h3>${edit ? 'Ubah Layanan' : 'Layanan baru'}</h3><p>${edit ? 'Ubah pengaturan layanan' : 'Buat dan atur layanan baru'}</p></div><button class="service-close" type="button" aria-label="Tutup"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m6 6 12 12M18 6 6 18"/></g></svg></button></div><form class="service-form"><label>Nama <span>*</span><input id="service-name" maxlength="100" required value="${esc(service?.name || '')}" placeholder="Frezen Gui"></label><label>Deskripsi<input id="service-description" maxlength="500" value="${esc(service?.description || '')}" placeholder="Deskripsi layanan (opsional)"></label><label>Tautan yang dikonfigurasi<input id="service-link" maxlength="200" readonly value="${esc(service?.configured_link || (service?.slug ? keyUrl(service.slug) : ''))}" placeholder="https://example.com/get-key/frezen"><small>Tautan publik untuk mendapatkan kunci terhubung ke Layanan ini.</small></label><label>Slug layanan<input id="service-slug" maxlength="50" pattern="[A-Za-z0-9_-]{3,50}" required value="${esc(service?.slug || '')}" placeholder="frezen"><small>Contoh: <b>/get-key/frezen</b></small></label><div class="service-option"><div><b>Layanan premium</b><small>Tandai layanan ini sebagai premium.</small></div><input id="service-premium" type="checkbox" ${service?.premium ? 'checked' : ''}></div><div class="service-option"><div><b>Mode tanpa kunci</b><small>Lewati verifikasi kunci untuk layanan ini.</small></div><input id="service-keyless" type="checkbox" ${service?.keyless ? 'checked' : ''}></div><div class="service-days"><b>Hari tanpa kunci</b><small>Mode tanpa kunci aktif pada hari yang dipilih (UTC).</small><div class="day-grid">${days.map((day, index) => `<label><span>${day}</span><input class="service-day" type="checkbox" data-day="${index}" ${service?.days?.includes(index) ? 'checked' : ''}></label>`).join('')}</div></div><p class="service-note">Tautan yang dikonfigurasi stays in Layanan. Provider configuration is managed separately in the Providers tab and connects back to this Service.</p><div class="service-form-actions"><button class="primary" type="submit">${edit ? 'Simpan' : 'Buat'}</button><button class="secondary" type="button" id="service-cancel">Batal</button></div></form></section>`;
  document.body.appendChild(wrap);

  const close = () => wrap.remove();
  const slugInput = wrap.querySelector('#service-slug');
  const linkInput = wrap.querySelector('#service-link');
  const updateUrl = () => { linkInput.value = slugify(slugInput.value) ? keyUrl(slugify(slugInput.value)) : ''; };
  slugInput.addEventListener('input', updateUrl);
  wrap.querySelector('.service-close').onclick = close;
  wrap.querySelector('#service-cancel').onclick = close;
  wrap.onclick = (event) => { if (event.target === wrap) close(); };

  wrap.querySelector('form').onsubmit = (event) => {
    event.preventDefault();
    const name = wrap.querySelector('#service-name').value.trim();
    const slug = slugify(slugInput.value);
    if (!name || slug.length < 3) return;
    const list = read();
    if (list.some((row) => row.slug === slug && row.id !== service?.id)) { alert('Slug layanan ini sudah digunakan.'); return; }
    const item = {
      id: service?.id || id(),
      name,
      slug,
      configured_link: keyUrl(slug),
      description: wrap.querySelector('#service-description').value.trim(),
      premium: wrap.querySelector('#service-premium').checked,
      keyless: wrap.querySelector('#service-keyless').checked,
      days: [...wrap.querySelectorAll('.service-day:checked')].map((input) => Number(input.dataset.day)),
      updated_at: new Date().toISOString(),
    };
    write(edit ? list.map((row) => row.id === item.id ? item : row) : [item, ...list]);
    close();
    renderLayanan();
  };
}

function renderLayanan() {
  const root = document.querySelector('#content'); if (!root) return;
  const services = read();
  root.innerHTML = `<div class="service-page"><div class="service-header"><div class="service-icon" aria-hidden="true"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></g></svg></div><div><h2>Layanan</h2><p>Buat dan kelola layanan beserta tautan kunci yang digunakan.</p></div></div><button class="primary service-new" id="service-new"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></g></svg><span>Layanan baru</span></button><select class="service-sort" aria-label="Pengurutan layanan"><option>Nama ↑</option><option>Nama ↓</option><option>Status</option></select>${services.length ? `<div class="service-count"><b>${services.length}</b><span>/ 10 Layanan</span><i></i></div><div class="service-list">${services.map((service) => `<article class="service-card" data-id="${esc(service.id)}"><div class="service-card-head"><div class="service-card-icon" aria-hidden="true"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></g></svg></div><div><h3>${esc(service.name)} ${service.premium ? '<span class="premium-tag"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3 2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3Z"/></g></svg> Premium</span>' : ''}</h3><p>${esc(service.description || 'Deskripsi belum tersedia')}</p></div></div><div class="service-configured-link"><small>Tautan yang dikonfigurasi</small><div><code>${esc(service.configured_link || keyUrl(service.slug || 'your-slug'))}</code><button class="secondary service-copy" type="button">Salin</button></div></div><div class="service-badges"><span>${service.keyless ? 'Mode tanpa kunci aktif' : 'Verifikasi kunci'}</span><span>${service.slug ? `Slug: ${esc(service.slug)}` : 'Slug belum diatur'}</span></div><div class="service-actions"><button class="secondary service-configure" type="button"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m14 5 5 5M4 20l4-.8L19 8l-3-3L5 16l-1 4Z"/></g></svg><span>Atur tautan</span></button><button class="secondary service-edit" type="button">Ubah</button><button class="secondary service-more" type="button" aria-label="Opsi lainnya"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></g></svg></button></div></article>`).join('')}</div>` : `<div class="service-empty"><div class="service-empty-icon" aria-hidden="true"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></g></svg></div><b>Belum ada layanan</b><span>Buat layanan pertama dan atur tautan kunci publiknya.</span><button class="primary" id="service-empty-new"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></g></svg> Layanan baru</button></div>`}</div>`;
  root.querySelector('#service-new')?.addEventListener('click', () => modal({}));
  root.querySelector('#service-empty-new')?.addEventListener('click', () => modal({}));
  root.querySelectorAll('.service-configure,.service-edit').forEach((button) => button.addEventListener('click', () => { const service = read().find((row) => row.id === button.closest('.service-card')?.dataset.id); if (service) modal({ edit: true, service }); }));
  root.querySelectorAll('.service-copy').forEach((button) => button.addEventListener('click', async () => { const value = button.closest('.service-configured-link')?.querySelector('code')?.textContent || ''; try { await navigator.clipboard.writeText(value); button.textContent = 'Tersalin'; setTimeout(() => { button.textContent = 'Salin'; }, 1200); } catch {} }));
  root.querySelectorAll('.service-more').forEach((button) => button.addEventListener('click', () => { const service = read().find((row) => row.id === button.closest('.service-card')?.dataset.id); if (!service) return; if (!confirm(`Hapus layanan "${service.name}"?`)) return; write(read().filter((row) => row.id !== service.id)); renderLayanan(); }));
}

window.FrezenDashboardPanels = window.FrezenDashboardPanels || {};
window.FrezenDashboardPanels.services = renderLayanan;
