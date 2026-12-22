(() => {
  const escapeHtml = (value) => String(value ?? '').replace(/[&<>\"']/g, (c) => ({ '&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',"'":'&#39;' }[c]));

  async function api(url, options = {}) {
    const response = await fetch(url, {
      credentials: 'same-origin',
      cache: 'no-store',
      ...options,
      headers: { accept: 'application/json', ...(options.headers || {}) },
    });
    if (response.status === 401) {
      location.href = '/login';
      throw new Error('SESSION_EXPIRED');
    }
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || data.message || `HTTP ${response.status}`);
    return data;
  }

  function showModal(title, value, unavailable = false) {
    document.querySelector('#key-secret-modal')?.remove();
    const modal = document.createElement('div');
    modal.id = 'key-secret-modal';
    modal.innerHTML = `<div style="position:fixed;inset:0;z-index:4000;background:rgba(0,0,0,.68);backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;padding:16px"><section style="width:min(100%,560px);background:#1b1723;border:1px solid rgba(255,255,255,.08);border-radius:18px;box-shadow:0 30px 100px rgba(0,0,0,.5);overflow:hidden"><header style="display:flex;justify-content:space-between;align-items:center;padding:18px 20px;border-bottom:1px solid rgba(255,255,255,.06)"><div><p class="eyebrow" style="margin:0 0 4px">SISTEM KUNCI</p><h3 style="margin:0">${escapeHtml(title)}</h3></div><button id="key-secret-close" type="button" aria-label="Tutup"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m6 6 12 12M18 6 6 18"/></g></svg></button></header><div style="padding:20px"><label style="display:block;color:#9ba6b5;font-size:11px;margin-bottom:7px">Kunci asli</label><div style="display:flex;gap:8px"><input id="key-secret-value" type="text" value="${escapeHtml(value)}" readonly style="flex:1;min-width:0;border:1px solid rgba(255,255,255,.08);border-radius:10px;background:#0d0a11;color:#fff;padding:12px;font:12px ui-monospace,monospace"><button id="key-secret-copy" class="key-button primary" ${unavailable ? 'disabled' : ''}>Salin</button></div><p style="margin:10px 0 0;color:#7e8a9b;font-size:11px">${unavailable ? 'Kunci ini dibuat sebelum fitur penayangan kunci aman tersedia sehingga tidak dapat dipulihkan. Buat kunci baru untuk menyimpan salinan terenkripsi yang dapat ditampilkan.' : 'Kunci didekripsi hanya untuk permintaan Owner ini dan tidak pernah disertakan dalam API daftar kunci.'}</p></div><footer style="display:flex;justify-content:flex-end;padding:14px 20px;border-top:1px solid rgba(255,255,255,.06)"><button id="key-secret-done" class="key-button secondary">Selesai</button></footer></section></div>`;
    document.body.appendChild(modal);
    const close = () => modal.remove();
    modal.querySelector('#key-secret-close').onclick = close;
    modal.querySelector('#key-secret-done').onclick = close;
    modal.querySelector('#key-secret-copy').onclick = async () => {
      try {
        await navigator.clipboard.writeText(value);
        modal.querySelector('#key-secret-copy').textContent = 'Tersalin';
      } catch {
        alert('Kunci tidak dapat disalin otomatis. Pilih kunci lalu salin secara manual.');
      }
    };
  }

  async function reveal(keyId) {
    try {
      const data = await api(`/api/v1/key-control/keys/${encodeURIComponent(keyId)}/secret`);
      showModal('Kunci', data.key || '');
    } catch (error) {
      if (String(error.message) === 'KEY_SECRET_UNAVAILABLE') {
        showModal('Kunci tidak tersedia', '', true);
        return;
      }
      alert(`Kunci tidak dapat ditampilkan: ${error.message}`);
    }
  }

  async function copyKey(keyId) {
    try {
      const data = await api(`/api/v1/key-control/keys/${encodeURIComponent(keyId)}/secret`);
      await navigator.clipboard.writeText(data.key);
      alert('Kunci berhasil disalin.');
    } catch (error) {
      if (String(error.message) === 'KEY_SECRET_UNAVAILABLE') {
        alert('Kunci ini tidak dapat dipulihkan karena dibuat sebelum fitur penayangan kunci aman tersedia.');
        return;
      }
      alert(`Kunci tidak dapat disalin: ${error.message}`);
    }
  }

  async function deleteKey(keyId) {
    if (!confirm('Hapus kunci ini secara permanen? Kunci, catatan lisensi, dan ikatan HWID terkait akan dihapus.')) return;
    try {
      await api(`/api/v1/key-control/keys/${encodeURIComponent(keyId)}`, { method: 'DELETE' });
      document.querySelector('#key-refresh')?.click();
      alert('Kunci berhasil dihapus.');
    } catch (error) {
      alert(`Kunci tidak dapat dihapus: ${error.message}`);
    }
  }

  function enhanceCard(card) {
    if (!card || card.dataset.keySecretEnhanced === '1') return;
    const idNode = card.querySelector('.key-card-id');
    const keyId = idNode?.textContent?.split('·')[0]?.trim();
    const actions = card.querySelector('.key-card-actions');
    if (!keyId || !actions) return;
    card.dataset.keySecretEnhanced = '1';

    actions.querySelectorAll('[data-copy-id]').forEach((button) => button.remove());
    actions.querySelectorAll('[data-action="hwid"]').forEach((button) => button.remove());

    const view = document.createElement('button');
    view.className = 'key-button secondary';
    view.textContent = 'Lihat kunci';
    view.dataset.keySecretAction = 'view';
    view.dataset.keyId = keyId;

    const copy = document.createElement('button');
    copy.className = 'key-button secondary';
    copy.textContent = 'Salin kunci';
    copy.dataset.keySecretAction = 'copy';
    copy.dataset.keyId = keyId;

    const remove = document.createElement('button');
    remove.className = 'key-button danger';
    remove.textContent = 'Hapus';
    remove.dataset.keySecretAction = 'delete';
    remove.dataset.keyId = keyId;

    actions.prepend(view, copy);
    actions.appendChild(remove);
  }

  function enhanceAll() {
    document.querySelectorAll('#key-list .key-card').forEach(enhanceCard);
  }

  document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-key-secret-action]');
    if (!button) return;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    const action = button.dataset.keySecretAction;
    const id = button.dataset.keyId;
    if (action === 'view') reveal(id);
    else if (action === 'copy') copyKey(id);
    else if (action === 'delete') deleteKey(id);
  }, true);

  const observer = new MutationObserver(enhanceAll);
  observer.observe(document.body, { childList: true, subtree: true });
  window.setTimeout(enhanceAll, 0);
})();
