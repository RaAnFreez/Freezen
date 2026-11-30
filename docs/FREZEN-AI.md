# Frezen Pixel Lab

Frezen AI kini menjadi **Frezen Pixel Lab**, workspace privat untuk menghasilkan asset pixel art game melalui Cloudflare Workers AI. Halaman tetap tersedia di /ai dan hanya dapat digunakan oleh akun **OWNER**.

## Asset workspace

Kategori yang tersedia:
- Character dan creature
- Props dan inventory items
- Nature, tanaman, dan crop
- Crop growth stages: seed, sprout, young, mature, flowering, fruiting, dan harvest.
- Tileset dan environment
- UI icon dan visual effects

Preset art direction mencakup handcrafted 16-bit, cozy farm RPG, classic RPG, fantasy, dark dungeon, retro sci-fi, dan cute. Pengguna dapat memilih canvas pixel 16, 24, 32, 48, 64, 96, atau 128 piksel.

## Image provider

Generator menggunakan model @cf/black-forest-labs/flux-1-schnell melalui binding native Cloudflare Workers AI bernama AI. Model menghasilkan gambar sumber; browser kemudian melakukan pixel reduction, palette reduction, dan nearest-neighbor export ke ukuran canvas yang dipilih.

- Model: https://developers.cloudflare.com/workers-ai/models/flux-1-schnell/
- Workers AI limits: https://developers.cloudflare.com/workers-ai/platform/limits/
- Workers AI pricing: https://developers.cloudflare.com/workers-ai/platform/pricing/

FLUX menghasilkan gambar sumber, bukan file sprite transparan atau sprite sheet yang sudah dipisahkan per frame. Pilihan latar magenta menggunakan edge-color removal di browser; hasil transparansi bergantung pada seberapa rata latar yang dihasilkan model dan mungkin perlu dirapikan sebelum masuk ke game engine. Untuk tileset, grid hasil perlu diperiksa sebelum digunakan.

## Endpoint

- GET /api/v1/ai/status — status model dan konfigurasi generator.
- POST /api/v1/ai/generate — menghasilkan satu asset per request.

Request body menerima prompt (maksimal 550 karakter), category, style, pixelSize, background, steps, avoid (maksimal 100 karakter), dan optional seed. Batas input menjaga prompt gabungan tetap berada dalam batas model FLUX. Server memvalidasi semua opsi, membatasi payload, memeriksa same-origin mutation, dan memerlukan session privat dengan role OWNER.

## Penyimpanan

Riwayat hingga 12 asset disimpan di localStorage browser yang sedang digunakan. File PNG diunduh langsung dari browser. Asset tidak ditulis ke D1 atau R2 oleh fitur ini dan tidak tersinkron otomatis antar perangkat. Membersihkan data situs/browser dapat menghapus riwayat lokal.

## Konfigurasi

Pastikan environment target memiliki:
- Workers AI binding bernama AI.
- FREZEN_AI_ENABLED = true.

Model dikunci pada FLUX.1 schnell. Konfigurasi development dan staging tetap disabled secara default; production mengikuti nilai yang sudah ada di wrangler.toml. Status dapat diperiksa setelah login Owner melalui /api/v1/ai/status.

## Operasional

Pemakaian model tunduk pada kuota, rate limit, dan biaya akun Cloudflare. Jangan menganggap generator tanpa batas. Tidak ada perubahan D1, migrasi, secret baru, atau deployment otomatis dari perubahan ini.
