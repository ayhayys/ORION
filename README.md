# ORION · Website KKM UIN Malang

Landing page kelompok KKM ORION, Desa Oro-Oro Ombo, Kota Batu.
Stack: Astro + Tailwind CSS + GSAP + Three.js.

## Menjalankan

```sh
npm ci
npm run dev -- --background    # http://localhost:4321
npm run check:source            # verifikasi referensi konten dan aset sebelum build
npm run build                  # hasil statis di dist/
npm run check:immersive         # verifikasi HTML hasil build
```

## Review immersive web (branch immersive-web)

Buka halaman utama `/`, bukan halaman presentasi terpisah. Navigasi menuju seluruh
bagian: tentang, filosofi, lokasi, anggota, program, timeline, dokumentasi, capaian,
penutup, dan komentar.

Jika menjalankan Node di WSL dengan project di `/mnt/c/`, Vite mungkin tidak
mendeteksi perubahan yang ditulis dari Windows. Polling sekarang aktif otomatis
untuk project pada drive yang di-mount oleh WSL (atur `ORION_POLL=0` untuk menonaktifkannya).
Hentikan server lama ketika mengganti branch atau meninjau perubahan besar:

```sh
cd /mnt/c/Users/dian/Documents/KKM/ORION
git switch immersive-web
npm run astro -- dev stop
npm run dev -- --background
npm run check:immersive -- http://localhost:4321/
```

Untuk review produksi yang bebas dari cache dev server, gunakan port berbeda:

```sh
npm run build
npm run check:immersive
npm run preview -- --port 4322
# Buka http://localhost:4322/ dan refresh halaman.
```

Preview Astro hanya menyajikan situs statis. Pengiriman komentar harus diuji
dengan Worker Cloudflare lokal (`npx wrangler dev --local`) atau di situs yang sudah deploy.

Periksa desktop dan HP, navigasi menu, pilihan anggota, tautan setiap proker, peta,
serta tampilan tanpa WebGL atau dengan reduced motion. Scroll tetap native;
GSAP menghaluskan kamera/objek mengikuti scroll, bukan mengambil alih input.

Relief dan model 3D program berupa ilustrasi, bukan peta atau bukti dokumentasi.
Entri yang masih memakai sampul Coming Soon ditandai rencana/konfirmasi.
Tambahkan foto asli via CMS setelah kegiatan berlangsung. Jumlah program dan
anggota berasal dari konten, bukan angka dampak yang dikarang.

## Struktur penting

| Path | Isi |
|---|---|
| `src/pages/index.astro` | Halaman Home |
| `src/pages/dokumentasi/[id].astro` | Halaman detail tiap dokumentasi |
| `src/content/` | Konten yang diedit dari admin panel: proker, anggota, divisi, dokumentasi, `site.json` |
| `src/content.config.ts`, `src/data/content.ts` | Schema konten dan pemuatnya (build gagal kalau ada entri yang salah) |
| `src/data/site.ts` | Teks yang terikat desain: akronim, navigasi, anatomi logo |
| `public/admin/` | Admin panel (Sveltia CMS) dan `config.yml` |
| `src/styles/global.css` | Palet ORION dan font |
| `src/scripts/emblem3d.ts` | Emblem 3D (Three.js) |
| `src/scripts/motion.ts` | Animasi GSAP |
| `src/components/immersive/`, `src/styles/immersive.css` | Halaman scrollytelling, layout, dan fallback |
| `src/scripts/program-world.ts`, `src/scripts/location-relief.ts` | Ilustrasi objek program dan relief 3D |
| `scripts/check-immersive.mjs` | Smoke test HTML hasil build atau dev server |
| `scripts/check-source.mjs` | Pemeriksaan awal referensi konten dan aset tanpa menjalankan dev server |
| `src/data/emblem.json`, `public/emblem/` | Bentuk dan tekstur potongan logo (dibuat otomatis) |
| `scripts/trace-logo.py` | Mengubah potongan logo PNG menjadi data 3D |

## Kalau logo berubah

Ganti PNG di folder `Logo + Filosofi`, lalu jalankan:

```sh
python scripts/trace-logo.py "../Logo + Filosofi"
```

Butuh Python dengan `opencv-python-headless`, `numpy`, dan `Pillow`.

## Kalau foto anggota berubah

Taruh PNG tanpa latar di `foto no bg/` (nama file = nama file anggota di `src/content/anggota/`), lalu jalankan:

```sh
python scripts/prep-members.py
```

Skrip menyamakan skala semua orang (dari kepala sampai kaki) dan membuat crop wajah untuk avatar.

## Admin panel

Admin panel ada di `/admin/` (Sveltia CMS). Isinya disimpan sebagai commit ke repo GitHub, lalu hosting membangun ulang situs (±1–2 menit).

Menu di admin panel:

| Menu | Isi | File |
|---|---|---|
| Pemaparan Proker | Bab scrollytelling: nama, kategori, subjudul, tagline, penjelasan, mitra, sasaran, lokasi, rangkaian kegiatan, dampak, foto latar | `src/content/pemaparan/` |
| Program Kerja | Daftar program ringkas (juga pilihan proker di Dokumentasi) | `src/content/proker/` |
| Dokumentasi | Foto di tali jemuran (sampul + galeri), keterangan, ringkasan, tanggal, cerita | `src/content/dokumentasi/`, foto di `src/assets/dokumentasi/` |
| Teks Judul Halaman | Label, judul, deskripsi, tombol tiap bagian di atas | `src/content/halaman/` |
| Anggota, Divisi, Info Situs | Carousel anggota, lokasi, periode, DPL | `src/content/anggota/`, `divisi/`, `site.json` |

Setiap menu bisa menambah, mengedit, dan menghapus entri (kecuali Teks Judul Halaman dan Info Situs, yang hanya diedit).
Foto yang diunggah otomatis dikecilkan ke WebP maks. 2400 px.

Di `npm run dev`, buka `http://localhost:4321/admin/index.html` (bukan `/admin/`). Tombol "Work with Local Repository" di Chrome/Edge mengedit file di folder ini langsung, tanpa login.

## Deploy (Cloudflare Pages + GitHub)

1. **Repo.** Buat repo di GitHub (private boleh), lalu dari folder ini:
   ```sh
   git init -b main
   git add .
   git commit -m "ORION web"
   git remote add origin https://github.com/USERNAME/orion-web.git
   git push -u origin main
   ```
   `foto no bg/` dan `no bg.zip` sudah di `.gitignore`.
2. **Hosting (Cloudflare Workers).** Dashboard → Compute → Workers & Pages → Create application → Import a repository → `ayhayys/ORION`.
   Nama Worker: `www`, subdomain akun `kkm-orion` (harus sama dengan `name` di `wrangler.jsonc`). Build command `npm run build`, deploy command `npx wrangler deploy`.
   `wrangler.jsonc` menyajikan `dist/` sebagai file statis. Node diambil dari `.nvmrc`.
   Setiap push ke `main` (termasuk dari admin panel) otomatis deploy.
3. **Login admin (GitHub App).** Panduan lengkap: https://github.com/sveltia/sveltia-cms-auth
   - Worker `sveltia-cms-auth` sudah di-deploy: `https://sveltia-cms-auth.kkm-orion.workers.dev` (Domains → workers.dev harus menyala).
   - GitHub App dengan Callback URL `https://sveltia-cms-auth.kkm-orion.workers.dev/callback`, izin Contents & Pull requests: Read and write, di-install hanya ke `ayhayys/ORION`.
   - Variabel worker: `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` (tipe Secret), `ALLOWED_DOMAINS` = `www.kkm-orion.workers.dev`.
4. **Config.** `repo` dan `base_url` di `public/admin/config.yml` sudah terisi.
5. **Admin lain.** Undang akun GitHub anggota sebagai collaborator repo (Settings → Collaborators). Hanya collaborator yang bisa menyimpan.

Tanpa langkah 3, admin tetap bisa masuk lewat "Sign In Using Access Token" (fine-grained token GitHub dengan izin Contents: Read and write untuk repo ini).

## Komentar pengunjung

- Section "Kesan & Pesan" (`#komentar`) mengirim ke `worker/index.ts` (`/api/komentar`). Data dan foto disimpan di database D1 `orion-komentar` (binding `DB`).
- Database dibuat otomatis oleh `wrangler deploy` pertama. Tabelnya dibuat otomatis oleh worker. Tidak perlu migrasi.
- Komentar langsung tampil. Moderasi di `/moderasi/`: sembunyikan, tampilkan lagi, atau hapus.
- Kata sandi moderasi = secret `ADMIN_KEY`: Dashboard → Workers & Pages → `www` → Settings → Variables and Secrets → Add → tipe **Secret**. Tanpa secret ini halaman moderasi menolak semua login.
- Batas: nama 2–60 karakter, komentar 2–1000 karakter, foto profil ≤ 300 KB, foto ≤ 1 MB (browser mengecilkan foto sebelum dikirim), 6 komentar per alamat IP per 10 menit.
- Uji lokal: `npm run build`, buat `.dev.vars` berisi `ADMIN_KEY=...` (sudah di `.gitignore`), lalu `npx wrangler dev --local`.

## Catatan

- Font judul memakai Fraunces sebagai pengganti Kinder (font display brand). Ganti `--font-display` di `global.css` kalau webfont Kinder berlisensi sudah ada.
- Sky Blue (`#5BA2E3`) hanya dipakai untuk teks di latar gelap. Di latar terang kontrasnya terlalu rendah.
- Emblem 3D dimuat setelah halaman tampil. Tanpa WebGL atau dengan pengaturan "kurangi gerakan", tampil gambar atau render statis.
