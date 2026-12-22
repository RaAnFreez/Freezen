(() => {
  const ID = 'frezen-script-obfuscation-status';
  const CSS_ID = `${ID}-style`;

  function style() {
    if (document.getElementById(CSS_ID)) return;
    const node = document.createElement('style');
    node.id = CSS_ID;
    node.textContent = `
      #${ID}{margin:0 0 16px;padding:12px 14px;border:1px solid rgba(168,92,255,.28);border-radius:12px;background:linear-gradient(180deg,rgba(92,37,126,.22),rgba(26,17,34,.88));color:#eee7f7;font-size:12px;line-height:1.45}
      #${ID} strong{color:#fff}
      #${ID} .meta{display:inline-flex;gap:6px;flex-wrap:wrap;margin-top:7px}
      #${ID} .pill{padding:4px 8px;border-radius:999px;border:1px solid rgba(181,108,255,.28);background:rgba(109,45,160,.22);color:#dfc4ff;font-size:10px;font-weight:800}
    `;
    document.head.appendChild(node);
  }

  function mount(modal) {
    if (!modal || modal.querySelector(`#${ID}`)) return;
    const body = modal.querySelector('.lua-modal-body');
    if (!body) return;
    style();
    const box = document.createElement('div');
    box.id = ID;
    box.innerHTML = '<strong>Perlindungan otomatis aktif</strong><br>Setiap unggahan Lua dan versi baru diproses di server sebelum disimpan dan dikirim melalui loader. Sumber Lua tidak digunakan untuk distribusi runtime. Ukuran maksimum sumber/hasil yang diterima: 3 MiB.' +
      '<div class="meta"><span class="pill">Advanced Techniques v1.1</span><span class="pill">Sangat tinggi</span><span class="pill">Perlindungan 100%</span><span class="pill">Encoding string XOR</span><span class="pill">Maks. 3 MiB</span></div>';
    body.prepend(box);
  }

  function scan() {
    document.querySelectorAll('.lua-modal').forEach(mount);
  }

  style();
  scan();
  document.addEventListener('DOMContentLoaded', scan, { once: true });
  new MutationObserver(scan).observe(document.body, { childList: true, subtree: true });
})();
