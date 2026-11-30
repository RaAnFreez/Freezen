# Frezen Pixel Lab

Frezen Pixel Lab adalah workspace privat untuk membuat asset pixel art game melalui Cloudflare Workers AI. Halaman /ai dan endpoint generator hanya dapat digunakan oleh akun OWNER.

## Asset types

Character, creature, prop, item, nature, crop, tileset, environment, UI, dan effect.

Crop stages: seed, sprout, young, mature, flowering, fruiting, dan harvest. Setiap stage memiliki deskripsi dan daftar elemen yang dilarang pada stage tersebut. Untuk menjaga satu tanaman tetap konsisten, generator dapat mengirim hasil stage sebelumnya sebagai referensi ketika deskripsi tanaman sama.

## Model and rendering

Model: @cf/black-forest-labs/flux-2-klein-9b.

- Model documentation: https://developers.cloudflare.com/workers-ai/models/flux-2-klein-9b/
- Multipart reference-image example: https://developers.cloudflare.com/changelog/post/2026-01-28-flux-2-klein-9b-workers-ai/
- Pricing: https://developers.cloudflare.com/workers-ai/models/flux-2-klein-9b/

Model menghasilkan gambar 512×512. Browser menyesuaikannya ke canvas 16, 24, 32, 48, 64, 96, atau 128 piksel, mengurangi palet warna, menambahkan outline hitam satu piksel jika dipilih, lalu mengekspor PNG 1× atau nearest-neighbor 4×.

Outline diproses di browser agar ketebalannya konsisten. Background hasil dapat berupa dark charcoal, warm light, atau transparent. Penghapusan latar memakai edge-color extraction sehingga latar yang tidak rata mungkin masih perlu dirapikan.

Untuk kontinuitas crop, hasil stage sebelumnya digunakan sebagai referensi hanya jika kategori dan deskripsi tanaman cocok. Deskripsi harus tetap sama saat berpindah stage. Aturan stage yang dipilih tetap mengalahkan detail yang tampak pada gambar referensi.

## API contract

- GET /api/v1/ai/status — status konfigurasi dan kemampuan generator.
- POST /api/v1/ai/generate — membuat satu asset.

Request body: prompt, category, style, pixelSize, background, outline, optional avoid, optional seed, optional cropStage, and optional referenceImage. Request bodies are bounded and validated. The endpoint preserves private-session Owner authorization and same-origin mutation checks.

FLUX.2 klein menerima gambar referensi melalui multipart input_image_0. File referensi dibatasi ke PNG yang dihasilkan oleh Pixel Lab dan ukuran payload aplikasi dibatasi di Worker.

## Local library

Riwayat maksimum 12 asset disimpan di localStorage browser saat ini. Asset tidak ditulis ke D1/R2 dan tidak tersinkron antar perangkat. Menghapus data situs/browser dapat menghapus riwayat tersebut.

## Operations

Workers AI model usage is subject to Cloudflare account quotas and pricing. FLUX.2 klein 9B has separate input-image and output-image pricing; check the model pricing page before high-volume generation. No D1 migration, new secret, or automatic production deployment is part of this feature.
