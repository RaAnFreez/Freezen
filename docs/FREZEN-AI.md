# Frezen Pixel Lab

Frezen Pixel Lab adalah workspace privat untuk membuat dan memproses sprite game. Halaman /ai dan endpoint generator hanya dapat digunakan oleh akun OWNER.

## Asset types

Character, creature, prop, item, nature, crop, tileset, environment, UI, dan effect.

## Asset references

Generator menerima satu gambar referensi PNG, JPG, atau WebP dari pengguna untuk menjaga identitas subjek, bentuk, proporsi, dan gaya visual. Gambar diperkecil di browser menjadi PNG di bawah 512×512 sebelum dikirim sebagai referensi ke Workers AI. Referensi hanya dipakai pada request tersebut; paket referensi tidak disalin ke repository, D1, atau R2.

Gunakan hanya gambar/aset yang memang boleh kamu gunakan sebagai referensi. Referensi gambar mengarahkan model, bukan menjamin salinan piksel atau kecocokan persis.

## Output layouts

- Static: satu asset pada canvas 512×512.
- Animation: satu permintaan menghasilkan 4 atau 6 frame dalam grid seimbang (2×2 atau 3×2).
- Crop growth: satu permintaan menghasilkan tujuh tahap dalam grid 4×2: seed, sprout, young, mature, flowering, fruiting, harvest, dengan satu sel terakhir dibiarkan kosong.

Grid internal dipakai agar request model tidak perlu memakai canvas ultra-wide. Setelah model mengembalikan satu gambar, browser memotong sel secara berurutan dari kiri ke kanan dan atas ke bawah, lalu menyusun tujuh/empat/enam frame itu menjadi satu PNG strip horizontal. Sistem tidak membuat permintaan AI baru untuk setiap frame.

FLUX.2 klein menerima gambar referensi melalui multipart `input_image_0`. Model image-reference dan ukuran canvas didukung oleh dokumentasi Cloudflare:
- Model: https://developers.cloudflare.com/workers-ai/models/flux-2-klein-9b/
- Multipart reference-image example: https://developers.cloudflare.com/changelog/post/2026-01-28-flux-2-klein-9b-workers-ai/

## Palette and rendering

Semua output memakai satu warna dasar yang dipilih melalui color picker, lalu dipetakan ke lima tingkat terang-gelap dengan hue yang sama. Outline hitam satu pixel ditambahkan setelah pemetaan warna agar tetap hitam. Background tersedia dalam dark charcoal, warm light, atau transparan.

Canvas hasil akhir memakai ukuran pixel 16, 24, 32, 48, 64, 96, atau 128. Unduhan tersedia dalam skala 1× dan nearest-neighbor 4×. Transparansi memakai edge-color extraction; latar yang tidak rata mungkin perlu dirapikan.

## API contract

- GET /api/v1/ai/status — status konfigurasi dan kemampuan generator.
- POST /api/v1/ai/generate — membuat satu asset atau satu sheet.

Request body: prompt, category, style, pixelSize, background, outline, monochromeColor, sheetMode, optional frameCount, optional avoid, optional seed, optional cropStage, and optional referenceImage. Request bodies are bounded and validated. Endpoint tetap memakai private-session Owner authorization dan same-origin mutation checks.

Jika Workers AI gagal, endpoint mengembalikan Request ID untuk pelacakan. Worker logs mencatat model, layout, dimensi request, frame count, penggunaan referensi, dan pesan error upstream tanpa mengirim detail internal ke browser.

## Local library

Riwayat maksimum 12 asset disimpan di localStorage browser saat ini. Asset tidak ditulis ke D1/R2 dan tidak tersinkron antar perangkat. Menghapus data situs/browser dapat menghapus riwayat tersebut.

## Operations

Workers AI model usage tunduk pada kuota dan biaya akun Cloudflare. Periksa halaman model dan pricing sebelum pemakaian volume besar. Fitur provider fal.ai memerlukan secret `FAL_KEY` hanya bila diaktifkan secara terpisah; tidak ada secret yang disimpan dalam repository, tidak ada perubahan D1 atau migrasi, dan tidak ada deployment otomatis.


## AI providers

- Cloudflare Workers AI FLUX.2 Klein 9B tetap tersedia sebagai provider Workers AI dan tunduk pada jatah harian 10.000 Neurons. Runtime binding tidak menyediakan pemakaian Neurons akun secara langsung, jadi Pixel Lab menampilkan batas harian dan status kuota setelah error, bukan angka pemakaian yang ditebak.
- fal.ai FLUX.3 Klein tersedia sebagai provider opsional melalui endpoint resmi `blackforestlabs/flux-3/klein/text-to-image` dan `blackforestlabs/flux-3/klein/edit-image`. Provider ini menggunakan saldo berbayar; UI menampilkan estimasi biaya per request dan memerlukan persetujuan eksplisit sebelum request dikirim.
- fal.ai dinonaktifkan secara default melalui `FAL_AI_ENABLED=false` dan `FAL_AI_PAID_USAGE_APPROVED=false`. Untuk mengaktifkannya, pemilik akun bersama orang tua/wali harus mengatur kedua variable ke `true` dan menyimpan API key sebagai Cloudflare Worker Secret `FAL_KEY`. Secret tidak pernah dikirim ke browser atau dicatat ke log.
- fal.ai menerima custom `image_size` dan data URI untuk referensi. Worker menggunakan queue API dan endpoint status server-side; browser hanya menerima job ID dan hasil gambar, tidak pernah menerima API key.
- Estimasi mengikuti jadwal harga terencana yang ditampilkan pada halaman model FLUX.3 Klein saat implementasi: 768px $0.008, 1K $0.009, 1.5K $0.011, 2K $0.014. Provider menyatakan harga final belum dikonfirmasi; angka UI bukan saldo akun maupun tagihan final.
- Puter.js tersedia sebagai provider client-side opsional. Worker tetap memvalidasi input dan menyiapkan prompt; SDK resmi Puter baru dimuat di browser ketika request Puter yang sudah disetujui dikirim, lalu gambar diproses oleh pipeline pixel yang sama. Tidak ada API key Puter di Worker atau repository.
- Puter menggunakan model user-pays: request dapat memakai kuota/kredit atau menimbulkan biaya sesuai akun dan ketentuan Puter. Fitur ini tidak dijanjikan gratis atau tanpa batas. UI meminta persetujuan untuk setiap request dan mengingatkan agar pemilik akun serta orang tua/wali memeriksa ketentuan akun sebelum digunakan.
- Tidak ada D1 migration, tabel baru, atau history server-side. Pengaturan fal.ai menggunakan Worker variable dan Worker Secret; Puter tidak memerlukan secret server-side.
